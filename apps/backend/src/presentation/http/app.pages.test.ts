import { describe, expect, it } from "bun:test";
import type { PermissionCode } from "@khena/shared";
import { PDFDocument } from "pdf-lib";
import { createTestContainer, signInAdmin } from "../../../tests/helpers/test-container";
import { createApp } from "./app";

interface Json {
  data?: unknown;
  error?: { code: string; message: string };
}

function setup(permissions: PermissionCode[]) {
  const container = createTestContainer();
  const app = createApp(container);
  const admin = signInAdmin(container, permissions);
  const send = async (method: string, path: string, form?: FormData) => {
    const headers: Record<string, string> = { ...(method === "GET" ? admin.read : admin.write) };
    // multipart: boundary diisi otomatis oleh Request, jadi content-type JSON harus dibuang.
    delete headers["content-type"];
    const res = await app.handle(
      new Request(`http://localhost/api${path}`, { method, headers, body: form }),
    );
    return { res, body: (await res.json()) as Json };
  };
  const publicGet = async (path: string) => {
    const res = await app.handle(new Request(`http://localhost/api${path}`));
    return { res, body: (await res.json()) as Json };
  };
  return { send, publicGet, container };
}

const JPEG = new Uint8Array([0xff, 1, 2, 3, 4]);
const heroData = (url: string) =>
  JSON.stringify({
    eyebrow: "e",
    headline: "h",
    image: { url, alt: "a" },
    ctaLabel: "c",
    ctaHref: "/x",
  });

function heroForm(status: string, withFile = true) {
  const form = new FormData();
  form.set("page", "home");
  form.set("section", "mainHero");
  form.set("status", status);
  form.set("data", heroData(withFile ? "@file:heroImage" : ""));
  if (withFile) form.set("heroImage", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
  return form;
}

describe("/api/admin/pages", () => {
  it("POST multipart membuat section (201) dan mengganti penanda file dengan URL", async () => {
    const { send } = setup(["page.create", "page.read"]);
    const created = await send("POST", "/admin/pages", heroForm("draft"));
    expect(created.res.status).toBe(201);
    const data = created.body.data as { id: string; data: { image: { url: string; alt: string } } };
    expect(data.data.image.url).toStartWith("http://storage.test/pages/home/mainHero/");
    expect(data.data.image.alt).toBe("a");
    const got = await send("GET", `/admin/pages/${data.id}`);
    expect(got.res.status).toBe(200);
    const list = await send("GET", "/admin/pages?page=home");
    expect((list.body.data as unknown[]).length).toBe(1);
  });

  it("POST kombinasi tidak dikenal 400, duplikat 409, file tidak dirujuk 400", async () => {
    const { send } = setup(["page.create"]);
    const unknown = heroForm("draft");
    unknown.set("section", "footer");
    expect((await send("POST", "/admin/pages", unknown)).res.status).toBe(400);
    expect((await send("POST", "/admin/pages", heroForm("draft"))).res.status).toBe(201);
    const dup = await send("POST", "/admin/pages", heroForm("draft"));
    expect(dup.res.status).toBe(409);
    expect(dup.body.error?.code).toBe("CONFLICT");

    const extra = heroForm("draft", false);
    extra.set("section", "bottomHero");
    extra.set("stray", new File([JPEG], "b.jpg", { type: "image/jpeg" }));
    expect((await send("POST", "/admin/pages", extra)).res.status).toBe(400);
  });

  it("POST file bukan gambar 415 dan status tidak valid 422", async () => {
    const { send } = setup(["page.create"]);
    const bad = heroForm("draft");
    bad.set("heroImage", new File([new Uint8Array([1, 2, 3])], "a.jpg", { type: "image/jpeg" }));
    expect((await send("POST", "/admin/pages", bad)).res.status).toBe(415);
    expect((await send("POST", "/admin/pages", heroForm("archived"))).res.status).toBe(422);
  });

  it("PATCH mengubah status dan menggantikan data; RBAC 403", async () => {
    const { send } = setup(["page.create", "page.update", "page.read"]);
    const created = await send("POST", "/admin/pages", heroForm("draft"));
    const id = (created.body.data as { id: string }).id;
    const patch = new FormData();
    patch.set("status", "published");
    const updated = await send("PATCH", `/admin/pages/${id}`, patch);
    expect(updated.res.status).toBe(200);
    expect((updated.body.data as { status: string }).status).toBe("published");

    const replace = new FormData();
    replace.set("data", heroData("@file:n"));
    replace.set("n", new File([JPEG], "n.jpg", { type: "image/jpeg" }));
    expect((await send("PATCH", `/admin/pages/${id}`, replace)).res.status).toBe(200);

    const noPerm = setup(["page.read"]);
    expect((await noPerm.send("POST", "/admin/pages", heroForm("draft"))).res.status).toBe(403);
    expect((await noPerm.send("PATCH", `/admin/pages/${id}`, patch)).res.status).toBe(403);
  });
});

describe("GET /api/pages (publik)", () => {
  it("hanya menampilkan section published, tanpa autentikasi", async () => {
    const { send, publicGet } = setup(["page.create"]);
    await send("POST", "/admin/pages", heroForm("draft"));
    expect((await publicGet("/pages")).body.data).toEqual([]);

    const published = heroForm("published", false);
    published.set("section", "bottomHero");
    await send("POST", "/admin/pages", published);
    const res = await publicGet("/pages?page=home");
    expect(res.res.status).toBe(200);
    const rows = res.body.data as { section: string }[];
    expect(rows.map((r) => r.section)).toEqual(["bottomHero"]);
    expect((await publicGet("/pages?page=home&section=mainHero")).body.data).toEqual([]);
  });
});

describe("katalog PDF", () => {
  it("upload lewat multipart: meta dihitung backend, GET /api/pages memberi URL publik", async () => {
    const { send, publicGet } = setup(["page.create"]);
    const document = await PDFDocument.create();
    document.addPage();
    document.addPage();
    const bytes = await document.save();
    const form = new FormData();
    form.set("page", "catalogue");
    form.set("section", "file");
    form.set("status", "published");
    form.set(
      "data",
      JSON.stringify({
        edition: "2026 Edition",
        fileUrl: "@file:catalogue",
        fileName: "",
        sizeBytes: 0,
        pageCount: 0,
        updatedAt: "",
      }),
    );
    form.set("catalogue", new File([bytes], "Khena 2026.pdf", { type: "application/pdf" }));
    expect((await send("POST", "/admin/pages", form)).res.status).toBe(201);

    const result = await publicGet("/pages?page=catalogue&section=file");
    expect(result.res.status).toBe(200);
    const [row] = result.body.data as { data: Record<string, unknown> }[];
    expect(row?.data).toMatchObject({
      edition: "2026 Edition",
      fileName: "Khena 2026.pdf",
      sizeBytes: bytes.byteLength,
      pageCount: 2,
    });
    expect(row?.data.fileUrl).toStartWith("http://storage.test/pages/catalogue/file/");
  });
});
