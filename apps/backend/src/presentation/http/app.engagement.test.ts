import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

interface Json {
  data?: unknown;
  meta?: unknown;
  error?: { code: string; message: string };
}

const PDF = new Uint8Array([0x25, 1, 2, 3, 4, 5]);

function setup(permissions: PermissionCode[] = []) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const access = container.fakes.access;
  const department = access.departments.seed("Produksi");
  const employmentType = access.employmentTypes.seed("Full-time");

  const send = async (method: string, path: string, body?: unknown, form = false) => {
    const headers: Record<string, string> = { ...(method === "GET" ? admin.read : admin.write) };
    if (form) delete headers["content-type"];
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
      }),
    );
    return res;
  };
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await send(method, path, body);
    return { res, body: (await res.json()) as Json };
  };
  /** Tanpa cookie sesi sama sekali: pengunjung. */
  const visitor = async (method: string, path: string, body?: unknown, form = false) => {
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, {
        method,
        headers: body === undefined || form ? {} : { "content-type": "application/json" },
        body: body === undefined ? undefined : form ? (body as FormData) : JSON.stringify(body),
      }),
    );
    return {
      res,
      body: (await res
        .clone()
        .json()
        .catch(() => null)) as Json | null,
    };
  };
  const createJob = async (overrides: Record<string, unknown> = {}) => {
    const created = await json("POST", "/admin/jobs", {
      jobTitle: "Staff Gudang",
      departmentId: department.id,
      employmentTypeId: employmentType.id,
      location: "Jakarta",
      status: "open",
      roleDescription: "Mengelola gudang",
      requirements: "Teliti",
      ...overrides,
    });
    return { ...created, job: created.body.data as { id: string; slug: string } };
  };
  return { json, send, visitor, createJob, access, container, department, employmentType };
}

const ALL: PermissionCode[] = [
  "job.create",
  "job.read",
  "job.update",
  "job.delete",
  "department.read",
  "employment_type.read",
  "applicant.read",
  "applicant.delete",
  "inquiry.read",
  "inquiry.update",
  "inquiry.delete",
  "lead.read",
  "lead.delete",
  "newsletter.read",
  "newsletter.delete",
];

function applyForm(fields: Record<string, string>, cv?: File) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (cv) form.set("cv", cv);
  return form;
}

describe("/api/admin/jobs dan referensi", () => {
  it("CRUD lowongan, slug otomatis, summary, RBAC", async () => {
    const s = setup(ALL);
    const created = await s.createJob();
    expect(created.res.status).toBe(201);
    expect(created.job.slug).toBe("staff-gudang");
    expect((created.body.data as { department: { name: string } }).department.name).toBe(
      "Produksi",
    );

    const list = await s.json("GET", "/admin/jobs?search=gudang");
    expect((list.body.data as unknown[]).length).toBe(1);
    expect((await s.json("GET", "/admin/jobs/summary")).body.data).toEqual({
      total: 1,
      open: 1,
      closed: 0,
    });
    const patched = await s.json("PATCH", `/admin/jobs/${created.job.id}`, {
      jobTitle: "Kepala Gudang",
      status: "closed",
    });
    expect(patched.res.status).toBe(200);
    expect((patched.body.data as { slug: string }).slug).toBe("kepala-gudang");

    expect((await s.json("DELETE", `/admin/jobs/${created.job.id}`)).res.status).toBe(200);
    expect((await s.json("GET", `/admin/jobs/${created.job.id}`)).res.status).toBe(404);

    const refs = await s.json("GET", "/admin/departments");
    expect(refs.body.data).toEqual([{ id: s.department.id, name: "Produksi" }]);
    expect((await s.json("GET", "/admin/employment-types")).res.status).toBe(200);
  });

  it("tanpa permission 403 dan tanpa referensi valid 404/422", async () => {
    const readOnly = setup(["job.read"]);
    expect((await readOnly.createJob()).res.status).toBe(403);
    expect((await readOnly.json("GET", "/admin/departments")).res.status).toBe(403);
    const s = setup(ALL);
    expect((await s.createJob({ departmentId: crypto.randomUUID() })).res.status).toBe(404);
    expect((await s.createJob({ status: "draft" })).res.status).toBe(422);
  });
});

describe("/api/careers (publik)", () => {
  it("daftar dan detail hanya lowongan open, lewat id atau slug, tanpa login", async () => {
    const s = setup(ALL);
    const open = await s.createJob();
    await s.createJob({ jobTitle: "Kasir", status: "closed" });
    const list = await s.visitor("GET", "/careers");
    expect(list.res.status).toBe(200);
    expect(list.body?.data).toEqual([
      expect.objectContaining({ slug: "staff-gudang", positionTitle: "Staff Gudang" }),
    ]);
    const bySlug = await s.visitor("GET", "/careers/staff-gudang");
    expect(bySlug.res.status).toBe(200);
    expect(bySlug.body?.data).toMatchObject({
      roleDescription: "Mengelola gudang",
      benefits: null,
    });
    expect((await s.visitor("GET", `/careers/${open.job.id}`)).res.status).toBe(200);
    expect((await s.visitor("GET", "/careers/kasir")).res.status).toBe(404);
  });

  it("apply multipart menyimpan pelamar dengan actor guest, lalu admin mengunduh CV", async () => {
    const s = setup(ALL);
    const { job } = await s.createJob();
    const applied = await s.visitor(
      "POST",
      "/careers/apply",
      applyForm(
        {
          jobId: job.id,
          name: "Budi",
          email: "Budi@Example.com",
          phone: "0812",
          description: "Halo",
        },
        new File([PDF], "cv.pdf", { type: "application/pdf" }),
      ),
      true,
    );
    expect(applied.res.status).toBe(201);
    expect(applied.body?.data).toEqual({ message: "application sent successfully" });
    expect(s.access.applicants.rows[0]).toMatchObject({
      email: "budi@example.com",
      createdBy: "guest:budi@example.com",
    });

    const list = await s.json("GET", "/admin/applicants");
    const applicant = (list.body.data as { id: string; cv: Record<string, unknown> }[])[0];
    expect(applicant?.cv).toEqual({
      fileName: "cv.pdf",
      mimeType: "application/pdf",
      sizeBytes: 6,
    });
    expect(JSON.stringify(list.body)).not.toContain("attachments/");

    const download = await s.send("GET", `/admin/applicants/${applicant?.id}/cv`);
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("application/pdf");
    expect(download.headers.get("content-disposition")).toContain("cv.pdf");
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(PDF);
  });

  it("apply ke lowongan closed 404, CV bertipe salah 415, tanpa email valid 422", async () => {
    const s = setup(ALL);
    const closed = await s.createJob({ status: "closed" });
    const base = { name: "Budi", email: "budi@example.com", phone: "0812" };
    expect(
      (
        await s.visitor(
          "POST",
          "/careers/apply",
          applyForm({ ...base, jobId: closed.job.id }),
          true,
        )
      ).res.status,
    ).toBe(404);
    const bad = applyForm(base, new File([new Uint8Array([1, 2, 3])], "cv.pdf"));
    expect((await s.visitor("POST", "/careers/apply", bad, true)).res.status).toBe(415);
    expect(
      (
        await s.visitor(
          "POST",
          "/careers/apply",
          applyForm({ ...base, email: "bukan-email" }),
          true,
        )
      ).res.status,
    ).toBe(422);
    // Lamaran spontan tanpa jobId dan tanpa CV sah.
    expect((await s.visitor("POST", "/careers/apply", applyForm(base), true)).res.status).toBe(201);
  });

  it("CV hanya bisa diunduh admin dengan permission applicant.read", async () => {
    const s = setup(ALL);
    await s.visitor(
      "POST",
      "/careers/apply",
      applyForm(
        { name: "Budi", email: "budi@example.com", phone: "0812" },
        new File([PDF], "cv.pdf"),
      ),
      true,
    );
    const id = s.access.applicants.rows[0]?.id ?? "";
    // Container terpisah tanpa admin yang login: tidak ada sesi sama sekali.
    const anonymous = await createApp(createTestContainer()).handle(
      new Request(`http://localhost/api/admin/applicants/${id}/cv`),
    );
    expect(anonymous.status).toBe(401);
    const noPerm = setup(["job.read"]);
    expect((await noPerm.send("GET", `/admin/applicants/${id}/cv`)).status).toBe(403);
    expect((await s.json("DELETE", `/admin/applicants/${id}`)).res.status).toBe(200);
    expect((await s.send("GET", `/admin/applicants/${id}/cv`)).status).toBe(404);
  });
});

describe("/api/inquiries dan /api/admin/inquiries", () => {
  it("pengunjung mengirim pesan dengan lampiran, admin membaca, bintang, balas, unduh, hapus", async () => {
    const s = setup(ALL);
    const sent = await s.visitor(
      "POST",
      "/inquiries",
      (() => {
        const form = applyForm({
          name: "Sari",
          email: "sari@example.com",
          phone: "0811",
          subject: "Tanya",
          message: "Halo",
        });
        form.set("attachment", new File([PDF], "brief.pdf"));
        return form;
      })(),
      true,
    );
    expect(sent.res.status).toBe(201);
    expect(sent.body?.data).toEqual({ message: "inquiry sent successfully" });

    const list = await s.json("GET", "/admin/inquiries?read=false");
    const item = (list.body.data as { id: string; readAt: string | null }[])[0];
    expect(item?.readAt).toBeNull();
    const id = item?.id ?? "";

    const read = await s.json("POST", `/admin/inquiries/${id}/read`);
    expect((read.body.data as { readAt: string }).readAt).toBeTruthy();
    expect((await s.json("GET", "/admin/inquiries?read=false")).body.data).toEqual([]);
    const starred = await s.json("POST", `/admin/inquiries/${id}/star`);
    expect((starred.body.data as { starredAt: string }).starredAt).toBeTruthy();
    expect((await s.json("GET", "/admin/inquiries?starred=true")).body.data).toHaveLength(1);
    const replied = await s.json("POST", `/admin/inquiries/${id}/reply`);
    expect((replied.body.data as { repliedAt: string }).repliedAt).toBeTruthy();

    const file = await s.send("GET", `/admin/inquiries/${id}/attachment`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-disposition")).toContain("brief.pdf");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(PDF);

    expect((await s.json("DELETE", `/admin/inquiries/${id}`)).res.status).toBe(200);
    expect((await s.json("GET", `/admin/inquiries/${id}`)).res.status).toBe(404);
  });

  it("validasi, RBAC, dan lampiran bertipe salah", async () => {
    const s = setup(["inquiry.read"]);
    const fields = {
      name: "Sari",
      email: "sari@example.com",
      phone: "0811",
      subject: "x",
      message: "y",
    };
    expect(
      (await s.visitor("POST", "/inquiries", applyForm({ ...fields, subject: "" }), true)).res
        .status,
    ).toBe(422);
    const bad = applyForm(fields);
    bad.set("attachment", new File([new Uint8Array([1, 2, 3])], "x.pdf"));
    expect((await s.visitor("POST", "/inquiries", bad, true)).res.status).toBe(415);
    const id = crypto.randomUUID();
    expect((await s.json("POST", `/admin/inquiries/${id}/read`)).res.status).toBe(403);
    expect((await s.json("DELETE", `/admin/inquiries/${id}`)).res.status).toBe(403);
    expect((await s.json("GET", "/admin/inquiries")).res.status).toBe(200);
  });
});

describe("/api/leads dan /api/newsletter", () => {
  const lead = {
    firstName: "Rina",
    lastName: "Wijaya",
    email: "rina@studio.id",
    country: "Indonesia",
    industry: "Interior",
    marketingConsent: true,
    privacyConsent: true,
  };

  it("lead publik 201, privacyConsent false ditolak 400, admin list dan delete", async () => {
    const s = setup(ALL);
    const ok = await s.visitor("POST", "/leads", lead);
    expect(ok.res.status).toBe(201);
    const refused = await s.visitor("POST", "/leads", { ...lead, privacyConsent: false });
    expect(refused.res.status).toBe(400);
    expect(refused.body?.error).toMatchObject({ message: "privacy consent is required" });
    expect((await s.visitor("POST", "/leads", { ...lead, email: "salah" })).res.status).toBe(422);

    const list = await s.json("GET", "/admin/leads?search=interior");
    const rows = list.body.data as { id: string; phone: string | null }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.phone).toBeNull();
    expect((await s.json("DELETE", `/admin/leads/${rows[0]?.id}`)).res.status).toBe(200);
    expect((await s.json("GET", "/admin/leads")).body.data).toEqual([]);
  });

  it("newsletter: email baru dan email yang sudah ada sama-sama 200 tanpa duplikat", async () => {
    const s = setup(ALL);
    const first = await s.visitor("POST", "/newsletter/subscribe", { email: "Budi@Example.com" });
    const second = await s.visitor("POST", "/newsletter/subscribe", { email: "budi@example.com" });
    expect(first.res.status).toBe(200);
    expect(second.res.status).toBe(200);
    expect(second.body).toEqual(first.body);
    const list = await s.json("GET", "/admin/newsletter-subscribers");
    expect(list.body.data).toEqual([
      expect.objectContaining({ email: "budi@example.com", source: "footer" }),
    ]);
    const id = (list.body.data as { id: string }[])[0]?.id;
    expect((await s.json("DELETE", `/admin/newsletter-subscribers/${id}`)).res.status).toBe(200);
    expect((await s.visitor("POST", "/newsletter/subscribe", { email: "salah" })).res.status).toBe(
      422,
    );
  });

  it("endpoint admin lead dan newsletter menolak tanpa permission", async () => {
    const s = setup(["job.read"]);
    expect((await s.json("GET", "/admin/leads")).res.status).toBe(403);
    expect((await s.json("GET", "/admin/newsletter-subscribers")).res.status).toBe(403);
  });

  it("form publik dibatasi per IP: lewat batas menjadi 429", async () => {
    const s = setup();
    let last = 200;
    for (let i = 0; i < 125; i++) {
      const res = await s.visitor("POST", "/newsletter/subscribe", { email: `u${i}@example.com` });
      last = res.res.status;
      if (last === 429) break;
    }
    expect(last).toBe(429);
  });
});
