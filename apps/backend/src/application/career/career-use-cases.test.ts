import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createTestContainer } from "../../../tests/helpers/test-container";
import type { ActionContext } from "../shared/action-context";

function setup() {
  const container = createTestContainer();
  const { departments, employmentTypes, jobs, attachments, applicants } = container.fakes.access;
  const dept = departments.seed("Produksi");
  const dept2 = departments.seed("Penjualan");
  const fulltime = employmentTypes.seed("Full-time");
  return {
    uc: container.useCases.career,
    storage: container.fakes.privateStorage,
    publicStorage: container.fakes.storage,
    logger: container.logger,
    jobs,
    attachments,
    applicants,
    dept,
    dept2,
    fulltime,
  };
}

const guest = (email: string): ActionContext => ({
  actor: { kind: "guest", email },
  requestId: "req-12345678",
});
const pdf = (size = 20) => new Uint8Array(size).fill(0x25);

type S = ReturnType<typeof setup>;

function jobInput(s: S, overrides: Record<string, unknown> = {}) {
  return {
    jobTitle: "Staff Gudang",
    departmentId: s.dept.id,
    employmentTypeId: s.fulltime.id,
    location: "Jakarta",
    status: "open" as const,
    roleDescription: "Mengelola gudang",
    requirements: "Teliti",
    ...overrides,
  };
}

describe("career.job.create / update / delete", () => {
  it("membuat slug otomatis dari judul dan sufiks saat bentrok", async () => {
    const s = setup();
    const first = await s.uc.createJob.execute(jobInput(s), adminCtx());
    const second = await s.uc.createJob.execute(jobInput(s), adminCtx());
    expect(first.slug).toBe("staff-gudang");
    expect(second.slug).toBe("staff-gudang-2");
    expect(first.createdBy).toBe("admin:admin-1");
    expect(first.department.name).toBe("Produksi");
  });

  it("menolak department atau employment type yang tidak ada (404)", async () => {
    const s = setup();
    await expect(
      s.uc.createJob.execute(jobInput(s, { departmentId: crypto.randomUUID() }), adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "department not found" });
    await expect(
      s.uc.createJob.execute(jobInput(s, { employmentTypeId: crypto.randomUUID() }), adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "employment type not found" });
  });

  it("menolak judul kosong setelah trim dan merapikan benefits kosong menjadi null", async () => {
    const s = setup();
    await expect(
      s.uc.createJob.execute(jobInput(s, { jobTitle: "   " }), adminCtx()),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const job = await s.uc.createJob.execute(jobInput(s, { benefits: "  " }), adminCtx());
    expect(job.benefits).toBeNull();
  });

  it("update membuat ulang slug hanya bila judul berubah", async () => {
    const s = setup();
    const job = await s.uc.createJob.execute(jobInput(s), adminCtx());
    const same = await s.uc.updateJob.execute(
      { id: job.id, jobTitle: "Staff Gudang", location: "Bandung" },
      adminCtx(),
    );
    expect(same.slug).toBe("staff-gudang");
    expect(same.location).toBe("Bandung");
    const renamed = await s.uc.updateJob.execute(
      { id: job.id, jobTitle: "Kepala Gudang", departmentId: s.dept2.id },
      adminCtx("admin-2"),
    );
    expect(renamed.slug).toBe("kepala-gudang");
    expect(renamed.department.name).toBe("Penjualan");
    expect(renamed.updatedBy).toBe("admin:admin-2");
  });

  it("update tidak bentrok dengan slug miliknya sendiri dan 404 untuk id tak dikenal", async () => {
    const s = setup();
    await s.uc.createJob.execute(jobInput(s, { jobTitle: "Kasir" }), adminCtx());
    const other = await s.uc.createJob.execute(jobInput(s, { jobTitle: "Sales" }), adminCtx());
    const renamed = await s.uc.updateJob.execute({ id: other.id, jobTitle: "Kasir" }, adminCtx());
    expect(renamed.slug).toBe("kasir-2");
    await expect(
      s.uc.updateJob.execute({ id: crypto.randomUUID(), location: "x" }, adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("delete adalah soft delete: hilang dari daftar dan slug bisa dipakai lagi", async () => {
    const s = setup();
    const job = await s.uc.createJob.execute(jobInput(s), adminCtx());
    await s.uc.deleteJob.execute({ id: job.id }, adminCtx());
    expect(s.jobs.rows).toHaveLength(1);
    await expect(s.uc.getJob.execute({ id: job.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const again = await s.uc.createJob.execute(jobInput(s), adminCtx());
    expect(again.slug).toBe("staff-gudang");
    await expect(s.uc.deleteJob.execute({ id: job.id }, adminCtx())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("list mendukung search dan summary menghitung per status", async () => {
    const s = setup();
    await s.uc.createJob.execute(jobInput(s), adminCtx());
    await s.uc.createJob.execute(
      jobInput(s, { jobTitle: "Kasir", status: "closed", location: "Surabaya" }),
      adminCtx(),
    );
    const found = await s.uc.listJobs.execute({ page: 1, limit: 20, search: "surabaya" });
    expect(found.items.map((j) => j.title)).toEqual(["Kasir"]);
    expect(await s.uc.jobSummary.execute()).toEqual({
      total: 2,
      open: 1,
      closed: 1,
    });
    expect((await s.uc.listDepartments.execute()).map((d) => d.name)).toEqual([
      "Penjualan",
      "Produksi",
    ]);
    expect(await s.uc.listEmploymentTypes.execute()).toHaveLength(1);
  });
});

describe("career.public_job", () => {
  it("hanya menampilkan lowongan open; detail lewat id maupun slug", async () => {
    const s = setup();
    const open = await s.uc.createJob.execute(jobInput(s), adminCtx());
    const closed = await s.uc.createJob.execute(
      jobInput(s, { jobTitle: "Kasir", status: "closed" }),
      adminCtx(),
    );
    const list = await s.uc.listPublicJobs.execute({ page: 1, limit: 20 });
    expect(list.items.map((j) => j.id)).toEqual([open.id]);
    expect((await s.uc.getPublicJob.execute({ idOrSlug: open.id })).slug).toBe("staff-gudang");
    expect((await s.uc.getPublicJob.execute({ idOrSlug: "staff-gudang" })).id).toBe(open.id);
    await expect(s.uc.getPublicJob.execute({ idOrSlug: closed.slug })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("career.applicant.apply", () => {
  it("menyimpan lamaran dengan email lowercase, actor guest, dan CV privat", async () => {
    const s = setup();
    const job = await s.uc.createJob.execute(jobInput(s), adminCtx());
    await s.uc.apply.execute(
      {
        jobId: job.id,
        name: " Budi ",
        email: "Budi@Example.COM",
        phone: "0812",
        description: "Saya berminat",
        cv: { name: "CV Budi.pdf", bytes: pdf() },
      },
      guest("budi@example.com"),
    );
    const row = s.applicants.rows[0];
    expect(row).toMatchObject({
      name: "Budi",
      email: "budi@example.com",
      createdBy: "guest:budi@example.com",
      description: "Saya berminat",
    });
    const attachment = s.attachments.rows[0];
    expect(attachment).toMatchObject({
      originalName: "CV Budi.pdf",
      mimeType: "application/pdf",
      sizeBytes: 20,
    });
    // Object key tidak memuat nama asli dan tidak pernah dibuat URL publiknya.
    expect(attachment?.objectKey).toMatch(/^attachments\/applicants\/.+\.pdf$/);
    expect(s.storage.objects.has(attachment?.objectKey ?? "")).toBe(true);
    expect(s.publicStorage.objects.size).toBe(0);
  });

  it("lamaran spontan tanpa jobId dan tanpa CV diperbolehkan", async () => {
    const s = setup();
    await s.uc.apply.execute(
      { name: "Sari", email: "sari@example.com", phone: "0811" },
      guest("sari@example.com"),
    );
    expect(s.applicants.rows[0]).toMatchObject({ jobId: null, cvAttachmentId: null });
  });

  it("menolak lowongan closed, tidak ada, atau sudah dihapus (404) tanpa upload", async () => {
    const s = setup();
    const closed = await s.uc.createJob.execute(jobInput(s, { status: "closed" }), adminCtx());
    const gone = await s.uc.createJob.execute(jobInput(s, { jobTitle: "Lain" }), adminCtx());
    await s.uc.deleteJob.execute({ id: gone.id }, adminCtx());
    for (const jobId of [closed.id, gone.id, crypto.randomUUID()]) {
      await expect(
        s.uc.apply.execute(
          {
            jobId,
            name: "A",
            email: "a@b.c",
            phone: "1",
            cv: { name: "cv.pdf", bytes: pdf() },
          },
          guest("a@b.c"),
        ),
      ).rejects.toMatchObject({ code: "NOT_FOUND", message: "job not found" });
    }
    expect(s.storage.objects.size).toBe(0);
    expect(s.applicants.rows).toHaveLength(0);
  });

  it("menolak CV bertipe salah (415), terlalu besar (413), atau kosong (400)", async () => {
    const s = setup();
    const run = (bytes: Uint8Array) =>
      s.uc.apply.execute(
        { name: "A", email: "a@b.c", phone: "1", cv: { name: "cv.pdf", bytes } },
        guest("a@b.c"),
      );
    await expect(run(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({
      message: "unsupported file type",
    });
    // Gambar bukan tipe CV yang diizinkan.
    await expect(run(new Uint8Array([0xff, 1, 2]))).rejects.toMatchObject({
      message: "unsupported file type",
    });
    await expect(run(pdf(5 * 1024 * 1024 + 1))).rejects.toMatchObject({
      message: "file too large",
    });
    await expect(run(new Uint8Array())).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(s.storage.objects.size).toBe(0);
  });

  it("menghapus file yang sudah diunggah bila penyimpanan baris gagal", async () => {
    const s = setup();
    s.applicants.create = async () => {
      throw new Error("db down");
    };
    await expect(
      s.uc.apply.execute(
        { name: "A", email: "a@b.c", phone: "1", cv: { name: "cv.pdf", bytes: pdf() } },
        guest("a@b.c"),
      ),
    ).rejects.toThrow("db down");
    expect(s.storage.objects.size).toBe(0);
  });

  it("menolak nama atau telepon yang kosong setelah trim", async () => {
    const s = setup();
    await expect(
      s.uc.apply.execute({ name: "  ", email: "a@b.c", phone: "1" }, guest("a@b.c")),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("career.applicant list / delete / download_cv", () => {
  async function withApplicant(s: S) {
    const job = await s.uc.createJob.execute(jobInput(s), adminCtx());
    await s.uc.apply.execute(
      {
        jobId: job.id,
        name: "Budi",
        email: "budi@example.com",
        phone: "0812",
        cv: { name: "cv.pdf", bytes: pdf() },
      },
      guest("budi@example.com"),
    );
    const applicant = s.applicants.rows[0];
    if (!applicant) throw new Error("applicant missing");
    return { job, applicantId: applicant.id };
  }

  it("list menyertakan lowongan, filter lowongan/department, dan metadata CV", async () => {
    const s = setup();
    const { job } = await withApplicant(s);
    const all = await s.uc.listApplicants.execute({ page: 1, limit: 20 });
    expect(all.items[0]).toMatchObject({
      name: "Budi",
      job: { id: job.id, title: "Staff Gudang", department: { name: "Produksi" } },
      cv: { originalName: "cv.pdf", mimeType: "application/pdf" },
    });
    const byDept = await s.uc.listApplicants.execute({
      page: 1,
      limit: 20,
      departmentId: s.dept2.id,
    });
    expect(byDept.total).toBe(0);
    const byJob = await s.uc.listApplicants.execute({ page: 1, limit: 20, jobId: job.id });
    expect(byJob.total).toBe(1);
  });

  it("lowongan yang dihapus membuat job pelamar menjadi null", async () => {
    const s = setup();
    const { job } = await withApplicant(s);
    await s.uc.deleteJob.execute({ id: job.id }, adminCtx());
    const all = await s.uc.listApplicants.execute({ page: 1, limit: 20 });
    expect(all.items[0]?.job).toBeNull();
  });

  it("download CV mengembalikan isi file; 404 bila pelamar atau CV tidak ada", async () => {
    const s = setup();
    const { applicantId } = await withApplicant(s);
    const { attachment, object } = await s.uc.downloadApplicantCv.execute({ id: applicantId });
    expect(attachment.mimeType).toBe("application/pdf");
    expect(object.sizeBytes).toBe(20);
    await expect(
      s.uc.downloadApplicantCv.execute({ id: crypto.randomUUID() }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "applicant not found" });

    await s.uc.apply.execute({ name: "Tanpa CV", email: "x@y.z", phone: "1" }, guest("x@y.z"));
    const noCv = s.applicants.rows[1];
    await expect(s.uc.downloadApplicantCv.execute({ id: noCv?.id ?? "" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "cv not found",
    });
  });

  it("download 404 bila objek hilang dari storage", async () => {
    const s = setup();
    const { applicantId } = await withApplicant(s);
    s.storage.objects.clear();
    await expect(s.uc.downloadApplicantCv.execute({ id: applicantId })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "file not found",
    });
  });

  it("delete: soft delete pelamar dan CV, objek storage dihapus, dan tidak muncul lagi", async () => {
    const s = setup();
    const { applicantId } = await withApplicant(s);
    const key = s.attachments.rows[0]?.objectKey ?? "";
    await s.uc.deleteApplicant.execute({ id: applicantId }, adminCtx());
    expect(s.applicants.rows[0]).toMatchObject({ deleted: true, deletedBy: "admin:admin-1" });
    expect(s.attachments.rows[0]?.deleted).toBe(true);
    expect(s.storage.objects.has(key)).toBe(false);
    await expect(
      s.uc.deleteApplicant.execute({ id: applicantId }, adminCtx()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await s.uc.listApplicants.execute({ page: 1, limit: 20 })).total).toBe(0);
  });

  it("kegagalan menghapus objek storage hanya dicatat, penghapusan tetap sukses", async () => {
    const s = setup();
    const { applicantId } = await withApplicant(s);
    s.storage.delete = async () => {
      throw new Error("s3 down");
    };
    await expect(s.uc.deleteApplicant.execute({ id: applicantId }, adminCtx())).resolves.toEqual({
      id: applicantId,
    });
    expect(s.applicants.rows[0]?.deleted).toBe(true);
  });
});
