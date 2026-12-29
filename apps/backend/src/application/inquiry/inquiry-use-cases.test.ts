import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { createTestContainer } from "../../../tests/helpers/test-container";
import type { ActionContext } from "../shared/action-context";

function setup() {
  const container = createTestContainer();
  const { inquiries, attachments, leads, newsletter } = container.fakes.access;
  return {
    inquiry: container.useCases.inquiry,
    marketing: container.useCases.marketing,
    storage: container.fakes.privateStorage,
    publicStorage: container.fakes.storage,
    clock: container.fakes.clock,
    inquiries,
    attachments,
    leads,
    newsletter,
  };
}

type S = ReturnType<typeof setup>;

const guest = (email: string): ActionContext => ({
  actor: { kind: "guest", email },
  requestId: "req-12345678",
});
const pdf = (size = 20) => new Uint8Array(size).fill(0x25);
const png = (size = 20) => new Uint8Array(size).fill(0x89);

const message = (overrides: Record<string, unknown> = {}) => ({
  name: "Sari",
  email: "Sari@Example.com",
  phone: "0811",
  subject: "Tanya produk",
  message: "Apakah kursi ini tersedia?",
  ...overrides,
});

async function submit(s: S, overrides: Record<string, unknown> = {}) {
  await s.inquiry.submit.execute(message(overrides), guest("sari@example.com"));
  const row = s.inquiries.rows.at(-1);
  if (!row) throw new Error("inquiry missing");
  return row;
}

describe("inquiry.message.submit", () => {
  it("menyimpan pesan dengan email lowercase dan actor guest, belum dibaca", async () => {
    const s = setup();
    const row = await submit(s);
    expect(row).toMatchObject({
      email: "sari@example.com",
      createdBy: "guest:sari@example.com",
      readAt: null,
      starredAt: null,
      repliedAt: null,
      attachmentId: null,
    });
  });

  it("menerima lampiran pdf dan gambar png, memberi object key privat", async () => {
    const s = setup();
    await submit(s, { attachment: { name: "brief.pdf", bytes: pdf() } });
    await submit(s, { attachment: { name: "foto.png", bytes: png() } });
    expect(s.attachments.rows.map((a) => a.mimeType)).toEqual(["application/pdf", "image/png"]);
    for (const attachment of s.attachments.rows) {
      expect(attachment.objectKey).toMatch(/^attachments\/inquiries\//);
      expect(s.storage.objects.has(attachment.objectKey)).toBe(true);
    }
    expect(s.publicStorage.objects.size).toBe(0);
  });

  it("menolak lampiran bertipe tidak dikenal, terlalu besar, dan field kosong", async () => {
    const s = setup();
    await expect(
      s.inquiry.submit.execute(
        message({ attachment: { name: "a.exe", bytes: new Uint8Array([1, 2]) } }),
        guest("a@b.c"),
      ),
    ).rejects.toMatchObject({ message: "unsupported file type" });
    await expect(
      s.inquiry.submit.execute(
        message({ attachment: { name: "a.pdf", bytes: pdf(5 * 1024 * 1024 + 1) } }),
        guest("a@b.c"),
      ),
    ).rejects.toMatchObject({ message: "file too large" });
    await expect(
      s.inquiry.submit.execute(message({ subject: "  " }), guest("a@b.c")),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(s.inquiries.rows).toHaveLength(0);
    expect(s.storage.objects.size).toBe(0);
  });

  it("menghapus lampiran yang terunggah bila penyimpanan gagal", async () => {
    const s = setup();
    s.inquiries.create = async () => {
      throw new Error("db down");
    };
    await expect(
      s.inquiry.submit.execute(
        message({ attachment: { name: "a.pdf", bytes: pdf() } }),
        guest("a@b.c"),
      ),
    ).rejects.toThrow("db down");
    expect(s.storage.objects.size).toBe(0);
  });
});

describe("inquiry.message read / star / reply", () => {
  it("mark_read mengisi read_at sekali dan idempoten", async () => {
    const s = setup();
    const row = await submit(s);
    const first = await s.inquiry.markRead.execute({ id: row.id }, adminCtx());
    expect(first.readAt).toEqual(new Date("2026-12-09T10:00:00.000Z"));
    s.clock.advance(60_000);
    const second = await s.inquiry.markRead.execute({ id: row.id }, adminCtx());
    expect(second.readAt).toEqual(first.readAt);
  });

  it("toggle_star menyalakan lalu mematikan bintang", async () => {
    const s = setup();
    const row = await submit(s);
    expect(
      (await s.inquiry.toggleStar.execute({ id: row.id }, adminCtx())).starredAt,
    ).not.toBeNull();
    expect((await s.inquiry.toggleStar.execute({ id: row.id }, adminCtx())).starredAt).toBeNull();
  });

  it("mark_replied selalu menimpa waktu balasan terakhir", async () => {
    const s = setup();
    const row = await submit(s);
    const first = await s.inquiry.markReplied.execute({ id: row.id }, adminCtx());
    s.clock.advance(3_600_000);
    const second = await s.inquiry.markReplied.execute({ id: row.id }, adminCtx());
    expect(second.repliedAt?.getTime()).toBe((first.repliedAt?.getTime() ?? 0) + 3_600_000);
  });

  it("404 untuk id yang tidak ada pada semua aksi", async () => {
    const s = setup();
    const id = crypto.randomUUID();
    for (const run of [
      () => s.inquiry.get.execute({ id }),
      () => s.inquiry.markRead.execute({ id }, adminCtx()),
      () => s.inquiry.toggleStar.execute({ id }, adminCtx()),
      () => s.inquiry.markReplied.execute({ id }, adminCtx()),
      () => s.inquiry.delete.execute({ id }, adminCtx()),
      () => s.inquiry.downloadAttachment.execute({ id }),
    ]) {
      await expect(run()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });
});

describe("inquiry.message.list", () => {
  it("memfilter read, starred, replied, dan search (nama/email/subjek)", async () => {
    const s = setup();
    const a = await submit(s, { name: "Andi", subject: "Garansi" });
    const b = await submit(s, { name: "Bayu", subject: "Pengiriman" });
    await s.inquiry.markRead.execute({ id: a.id }, adminCtx());
    await s.inquiry.toggleStar.execute({ id: b.id }, adminCtx());
    await s.inquiry.markReplied.execute({ id: b.id }, adminCtx());
    const list = (filter: Record<string, unknown>) =>
      s.inquiry.list.execute({ page: 1, limit: 20, ...filter });

    expect((await list({})).items.map((i) => i.name)).toEqual(["Bayu", "Andi"]);
    expect((await list({ read: true })).items.map((i) => i.name)).toEqual(["Andi"]);
    expect((await list({ read: false })).items.map((i) => i.name)).toEqual(["Bayu"]);
    expect((await list({ starred: true })).items.map((i) => i.name)).toEqual(["Bayu"]);
    expect((await list({ replied: false })).items.map((i) => i.name)).toEqual(["Andi"]);
    expect((await list({ search: "garansi" })).items.map((i) => i.name)).toEqual(["Andi"]);
    expect((await list({ search: "BAYU" })).total).toBe(1);
    expect(await s.inquiries.countUnread()).toBe(1);
  });
});

describe("inquiry.message delete / download_attachment", () => {
  it("download mengembalikan isi lampiran; 404 bila tidak ada lampiran", async () => {
    const s = setup();
    const withFile = await submit(s, { attachment: { name: "brief.pdf", bytes: pdf(33) } });
    const without = await submit(s);
    const { attachment, object } = await s.inquiry.downloadAttachment.execute({ id: withFile.id });
    expect(attachment).toMatchObject({ originalName: "brief.pdf", mimeType: "application/pdf" });
    expect(object.sizeBytes).toBe(33);
    await expect(s.inquiry.downloadAttachment.execute({ id: without.id })).rejects.toMatchObject({
      message: "attachment not found",
    });
  });

  it("delete: soft delete pesan dan lampiran, objek storage dihapus", async () => {
    const s = setup();
    const row = await submit(s, { attachment: { name: "brief.pdf", bytes: pdf() } });
    const key = s.attachments.rows[0]?.objectKey ?? "";
    await s.inquiry.delete.execute({ id: row.id }, adminCtx());
    expect(s.inquiries.rows[0]?.deleted).toBe(true);
    expect(s.attachments.rows[0]?.deleted).toBe(true);
    expect(s.storage.objects.has(key)).toBe(false);
    await expect(s.inquiry.get.execute({ id: row.id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("marketing.lead", () => {
  const leadInput = (overrides: Record<string, unknown> = {}) => ({
    firstName: "Rina",
    lastName: "Wijaya",
    email: "Rina@Studio.ID",
    country: "Indonesia",
    industry: "Interior",
    marketingConsent: false,
    privacyConsent: true,
    ...overrides,
  });

  it("menyimpan lead dengan email lowercase dan actor guest", async () => {
    const s = setup();
    await s.marketing.createLead.execute(leadInput({ phone: " 0812 " }), guest("rina@studio.id"));
    expect(s.leads.rows[0]).toMatchObject({
      email: "rina@studio.id",
      phone: "0812",
      privacyConsent: true,
      marketingConsent: false,
      createdBy: "guest:rina@studio.id",
    });
  });

  it("menolak bila privacy consent tidak true", async () => {
    const s = setup();
    await expect(
      s.marketing.createLead.execute(leadInput({ privacyConsent: false }), guest("a@b.c")),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "privacy consent is required" });
    expect(s.leads.rows).toHaveLength(0);
  });

  it("list dengan search, delete soft, dan 404 untuk id tak dikenal", async () => {
    const s = setup();
    await s.marketing.createLead.execute(leadInput(), guest("a@b.c"));
    await s.marketing.createLead.execute(
      leadInput({ firstName: "Doni", email: "doni@x.id", industry: "Hotel" }),
      guest("a@b.c"),
    );
    const found = await s.marketing.listLeads.execute({ page: 1, limit: 20, search: "hotel" });
    expect(found.items.map((l) => l.firstName)).toEqual(["Doni"]);
    const id = found.items[0]?.id ?? "";
    await s.marketing.deleteLead.execute({ id }, adminCtx());
    expect((await s.marketing.listLeads.execute({ page: 1, limit: 20 })).total).toBe(1);
    await expect(s.marketing.deleteLead.execute({ id }, adminCtx())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("marketing.newsletter", () => {
  it("berlangganan menyimpan email lowercase dengan source footer", async () => {
    const s = setup();
    const result = await s.marketing.subscribe.execute(
      { email: " Budi@Example.COM " },
      guest("budi@example.com"),
    );
    expect(result.created).toBe(true);
    expect(s.newsletter.rows[0]).toMatchObject({
      email: "budi@example.com",
      source: "footer",
      createdBy: "guest:budi@example.com",
    });
  });

  it("email yang sudah terdaftar tidak menggandakan baris dan tidak error", async () => {
    const s = setup();
    await s.marketing.subscribe.execute({ email: "budi@example.com" }, guest("budi@example.com"));
    const again = await s.marketing.subscribe.execute(
      { email: "BUDI@example.com" },
      guest("budi@example.com"),
    );
    expect(again.created).toBe(false);
    expect(s.newsletter.rows).toHaveLength(1);
  });

  it("setelah dihapus (soft), email yang sama boleh berlangganan lagi", async () => {
    const s = setup();
    await s.marketing.subscribe.execute({ email: "budi@example.com" }, guest("budi@example.com"));
    const id = s.newsletter.rows[0]?.id ?? "";
    await s.marketing.deleteSubscriber.execute({ id }, adminCtx());
    const again = await s.marketing.subscribe.execute(
      { email: "budi@example.com" },
      guest("budi@example.com"),
    );
    expect(again.created).toBe(true);
    await expect(s.marketing.deleteSubscriber.execute({ id }, adminCtx())).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("list dengan search", async () => {
    const s = setup();
    for (const email of ["a@x.id", "b@y.id"]) {
      await s.marketing.subscribe.execute({ email }, guest(email));
    }
    const found = await s.marketing.listSubscribers.execute({ page: 1, limit: 20, search: "y.id" });
    expect(found.items.map((i) => i.email)).toEqual(["b@y.id"]);
  });
});
