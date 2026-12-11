import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";
import { rejectionOf } from "../../../../tests/helpers/rejection";
import { auditInsert } from "../audit";
import { departments, employmentTypes } from "../schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());
const { repos, actor } = ctx;

async function seedRefs() {
  const dept = { id: crypto.randomUUID(), name: `Dept ${unique()}` };
  const type = { id: crypto.randomUUID(), name: `Tipe ${unique()}` };
  await ctx.db.insert(departments).values({ ...dept, ...auditInsert(actor) });
  await ctx.db.insert(employmentTypes).values({ ...type, ...auditInsert(actor) });
  return { dept, type };
}

async function createJob(
  refs: Awaited<ReturnType<typeof seedRefs>>,
  overrides: Partial<Parameters<typeof repos.jobs.create>[0]> = {},
) {
  const tag = unique();
  return repos.jobs.create(
    {
      id: crypto.randomUUID(),
      title: `Barista ${tag}`,
      slug: `barista-${tag}`,
      departmentId: refs.dept.id,
      employmentTypeId: refs.type.id,
      location: `Kota ${tag}`,
      status: "open",
      roleDescription: "Membuat kopi",
      requirements: "Rajin",
      benefits: null,
      ...overrides,
    },
    actor,
  );
}

describe("daftar tetap dan lowongan (integrasi)", () => {
  it("membaca department dan employment type, join nama pada lowongan", async () => {
    const refs = await seedRefs();
    expect((await repos.departments.findById(refs.dept.id))?.name).toBe(refs.dept.name);
    expect((await repos.departments.list()).map((d) => d.id)).toContain(refs.dept.id);
    expect((await repos.employmentTypes.list()).map((d) => d.id)).toContain(refs.type.id);
    expect(await repos.departments.findById(crypto.randomUUID())).toBeNull();

    const job = await createJob(refs);
    expect(job.department).toEqual(refs.dept);
    expect(job.employmentType).toEqual(refs.type);
    expect(job.createdBy).toBe("system");
  });

  it("slug unik hanya untuk baris aktif, findOpenByIdOrSlug hanya open, stats, search", async () => {
    const refs = await seedRefs();
    const open = await createJob(refs);
    expect(await rejectionOf(createJob(refs, { slug: open.slug }))).toBeInstanceOf(Error);
    expect(await repos.jobs.slugExists(open.slug)).toBe(true);
    expect(await repos.jobs.slugExists(open.slug, open.id)).toBe(false);

    expect((await repos.jobs.findOpenByIdOrSlug(open.slug))?.id).toBe(open.id);
    expect((await repos.jobs.findOpenByIdOrSlug(open.id))?.id).toBe(open.id);
    const closed = await createJob(refs, { status: "closed" });
    expect(await repos.jobs.findOpenByIdOrSlug(closed.slug)).toBeNull();
    expect((await repos.jobs.findById(closed.id))?.status).toBe("closed");

    const found = await repos.jobs.list({ page: 1, limit: 20, search: refs.dept.name });
    expect(found.items.map((j) => j.id).sort()).toEqual([open.id, closed.id].sort());
    expect((await repos.jobs.listOpen({ page: 1, limit: 100 })).items.map((j) => j.id)).toContain(
      open.id,
    );
    const stats = await repos.jobs.stats();
    expect(stats.total).toBe(stats.open + stats.closed);

    const updated = await repos.jobs.update(open.id, { title: "Baru", status: "closed" }, actor);
    expect(updated).toMatchObject({ title: "Baru", status: "closed" });

    await repos.jobs.softDelete(open.id, actor);
    expect(await repos.jobs.findById(open.id)).toBeNull();
    // Slug dari baris yang sudah dihapus boleh dipakai lagi.
    const reused = await createJob(refs, { slug: open.slug });
    expect(reused.slug).toBe(open.slug);
  });
});

describe("pelamar dan lampiran (integrasi)", () => {
  it("menyimpan pelamar dengan CV, filter, lowongan terhapus menjadi null, soft delete", async () => {
    const refs = await seedRefs();
    const job = await createJob(refs);
    const attachmentId = crypto.randomUUID();
    await repos.attachments.create(
      {
        id: attachmentId,
        objectKey: `attachments/applicants/${attachmentId}.pdf`,
        originalName: "cv.pdf",
        mimeType: "application/pdf",
        sizeBytes: 123,
      },
      actor,
    );
    const applicantId = crypto.randomUUID();
    await repos.applicants.create(
      {
        id: applicantId,
        jobId: job.id,
        name: "Budi",
        email: "budi@example.com",
        phone: "0812",
        description: null,
        cvAttachmentId: attachmentId,
      },
      { kind: "guest", email: "budi@example.com" },
    );
    const spontaneousId = crypto.randomUUID();
    await repos.applicants.create(
      {
        id: spontaneousId,
        jobId: null,
        name: "Sari",
        email: "sari@example.com",
        phone: "0811",
        description: "Halo",
        cvAttachmentId: null,
      },
      actor,
    );

    const found = await repos.applicants.findById(applicantId);
    expect(found).toMatchObject({
      name: "Budi",
      job: { id: job.id, department: refs.dept, employmentType: refs.type },
      cv: { id: attachmentId, originalName: "cv.pdf", sizeBytes: 123 },
    });

    const byDept = await repos.applicants.list({ page: 1, limit: 20, departmentId: refs.dept.id });
    expect(byDept.items.map((a) => a.id)).toEqual([applicantId]);
    const byType = await repos.applicants.list({
      page: 1,
      limit: 20,
      employmentTypeId: refs.type.id,
    });
    expect(byType.total).toBe(1);
    expect((await repos.applicants.list({ page: 1, limit: 20, jobId: job.id })).total).toBe(1);
    const everyone = await repos.applicants.list({ page: 1, limit: 100 });
    expect(everyone.items.map((a) => a.id)).toContain(spontaneousId);
    expect(everyone.items.find((a) => a.id === spontaneousId)?.job).toBeNull();

    await repos.jobs.softDelete(job.id, actor);
    expect((await repos.applicants.findById(applicantId))?.job).toBeNull();

    await repos.applicants.softDelete(applicantId, actor);
    await repos.attachments.softDelete(attachmentId, actor);
    expect(await repos.applicants.findById(applicantId)).toBeNull();
  });
});

describe("pesan, lead, dan newsletter (integrasi)", () => {
  it("pesan: filter read/starred/replied/search, update, countUnread, soft delete", async () => {
    const tag = unique();
    const unread = crypto.randomUUID();
    const done = crypto.randomUUID();
    for (const [id, subject] of [
      [unread, `Garansi ${tag}`],
      [done, `Kirim ${tag}`],
    ] as const) {
      await repos.inquiries.create(
        {
          id,
          name: "Sari",
          email: "sari@example.com",
          phone: "0811",
          subject,
          message: "Halo",
          attachmentId: null,
        },
        { kind: "guest", email: "sari@example.com" },
      );
    }
    const before = await repos.inquiries.countUnread();
    const at = new Date("2026-12-10T01:00:00Z");
    await repos.inquiries.update(done, { readAt: at, repliedAt: at, starredAt: at }, actor);
    expect(await repos.inquiries.countUnread()).toBe(before - 1);

    const search = (extra: Record<string, unknown>) =>
      repos.inquiries.list({ page: 1, limit: 20, search: tag, ...extra });
    expect((await search({})).total).toBe(2);
    expect((await search({ read: false })).items.map((i) => i.id)).toEqual([unread]);
    expect(
      (await search({ read: true, starred: true, replied: true })).items.map((i) => i.id),
    ).toEqual([done]);
    expect((await search({ starred: false })).items.map((i) => i.id)).toEqual([unread]);
    expect((await repos.inquiries.findById(done))?.readAt).toEqual(at);

    const cleared = await repos.inquiries.update(done, { starredAt: null }, actor);
    expect(cleared.starredAt).toBeNull();
    await repos.inquiries.softDelete(unread, actor);
    expect(await repos.inquiries.findById(unread)).toBeNull();
  });

  it("lead: simpan, cari, soft delete", async () => {
    const tag = unique();
    const id = crypto.randomUUID();
    await repos.leads.create(
      {
        id,
        firstName: `Rina${tag}`,
        lastName: "Wijaya",
        email: "rina@studio.id",
        phone: null,
        country: "Indonesia",
        industry: "Interior",
        marketingConsent: true,
        privacyConsent: true,
      },
      { kind: "guest", email: "rina@studio.id" },
    );
    const found = await repos.leads.list({ page: 1, limit: 20, search: tag });
    expect(found.items).toHaveLength(1);
    expect(found.items[0]).toMatchObject({ id, phone: null, privacyConsent: true });
    await repos.leads.softDelete(id, actor);
    expect(await repos.leads.findById(id)).toBeNull();
  });

  it("newsletter: createIfAbsent menolak duplikat aktif, mengizinkan lagi setelah soft delete", async () => {
    const email = `sub-${unique()}@example.com`;
    const guest = { kind: "guest", email } as const;
    const first = crypto.randomUUID();
    expect(
      await repos.newsletter.createIfAbsent({ id: first, email, source: "footer" }, guest),
    ).toBe(true);
    expect(
      await repos.newsletter.createIfAbsent(
        { id: crypto.randomUUID(), email, source: "footer" },
        guest,
      ),
    ).toBe(false);
    // Dua permintaan serentak: tepat satu yang menyimpan, tanpa error unik.
    const raceEmail = `race-${unique()}@example.com`;
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        repos.newsletter.createIfAbsent(
          { id: crypto.randomUUID(), email: raceEmail, source: "footer" },
          { kind: "guest", email: raceEmail },
        ),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(1);

    expect((await repos.newsletter.list({ page: 1, limit: 20, search: email })).total).toBe(1);
    expect(await repos.newsletter.isSubscribed(` ${email.toUpperCase()} `)).toBe(true);
    expect(await repos.newsletter.isSubscribed(`tidak-ada-${email}`)).toBe(false);
    await repos.newsletter.softDelete(first, actor);
    expect(await repos.newsletter.findById(first)).toBeNull();
    expect(await repos.newsletter.isSubscribed(email)).toBe(false);
    expect(
      await repos.newsletter.createIfAbsent(
        { id: crypto.randomUUID(), email, source: "footer" },
        guest,
      ),
    ).toBe(true);
  });
});

describe("CRUD department dan employment type (integrasi)", () => {
  it("create, findByName tanpa beda huruf, update, dan audit", async () => {
    const name = `Gudang ${unique()}`;
    const created = await repos.departments.create({ id: crypto.randomUUID(), name }, actor);
    expect((await repos.departments.findByName(name.toUpperCase()))?.id).toBe(created.id);
    const renamed = await repos.departments.update(created.id, `${name} 2`, actor);
    expect(renamed.name).toBe(`${name} 2`);
    expect(await repos.departments.findByName(name)).toBeNull();
    expect(
      await rejectionOf(repos.departments.update(crypto.randomUUID(), "X", actor)),
    ).toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("countActiveJobs menghitung lowongan aktif; soft delete menyembunyikan dan membebaskan nama", async () => {
    const refs = await seedRefs();
    expect(await repos.departments.countActiveJobs(refs.dept.id)).toBe(0);
    const job = await createJob(refs);
    expect(await repos.departments.countActiveJobs(refs.dept.id)).toBe(1);
    expect(await repos.employmentTypes.countActiveJobs(refs.type.id)).toBe(1);
    await repos.jobs.softDelete(job.id, actor);
    expect(await repos.departments.countActiveJobs(refs.dept.id)).toBe(0);

    await repos.departments.softDelete(refs.dept.id, actor);
    expect(await repos.departments.findById(refs.dept.id)).toBeNull();
    expect(await repos.departments.findByName(refs.dept.name)).toBeNull();
    // Nama yang sudah dihapus boleh dipakai lagi (unique index parsial).
    const again = await repos.departments.create(
      { id: crypto.randomUUID(), name: refs.dept.name },
      actor,
    );
    expect(again.name).toBe(refs.dept.name);
  });

  it("employment type: nama ganda aktif ditolak oleh unique index", async () => {
    const name = `Magang ${unique()}`;
    await repos.employmentTypes.create({ id: crypto.randomUUID(), name }, actor);
    expect(
      await rejectionOf(
        repos.employmentTypes.create({ id: crypto.randomUUID(), name: name.toUpperCase() }, actor),
      ),
    ).toBeInstanceOf(Error);
  });
});
