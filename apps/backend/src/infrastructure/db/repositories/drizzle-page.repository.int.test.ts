import { afterAll, describe, expect, it } from "bun:test";
import { and, eq, isNull } from "drizzle-orm";
import { createIntegrationContext } from "../../../../tests/helpers/int-context";
import { rejectionOf } from "../../../../tests/helpers/rejection";
import { pages } from "../schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

/** Mengosongkan kombinasi yang dipakai test (DB test dipakai bersama dan bisa sudah berisi seed). */
async function clear(page: string, section: string) {
  await ctx.db
    .update(pages)
    .set({ deletedAt: new Date(), deletedBy: "test" })
    .where(and(eq(pages.page, page), eq(pages.section, section), isNull(pages.deletedAt)));
}

const qna = (answer: string) => ({
  items: [{ id: "1", question: "q", answer, category: "c", updatedAt: "2026-12-01" }],
});

describe("DrizzlePageRepository (integrasi)", () => {
  it("menyimpan jsonb apa adanya dan membacanya kembali lewat semua jalur baca", async () => {
    await clear("shipping", "items");
    const id = crypto.randomUUID();
    const created = await ctx.repos.pages.create(
      { id, page: "shipping", section: "items", status: "draft", data: qna("pengiriman") },
      ctx.actor,
    );
    expect(created.data).toEqual(qna("pengiriman"));
    expect((await ctx.repos.pages.findById(id))?.data).toEqual(qna("pengiriman"));
    expect((await ctx.repos.pages.findByPageSection("shipping", "items"))?.id).toBe(id);

    const drafts = await ctx.repos.pages.list({ page: "shipping", status: "draft" });
    expect(drafts.map((p) => p.id)).toContain(id);
    expect(await ctx.repos.pages.list({ page: "shipping", status: "published" })).toEqual([]);

    const updated = await ctx.repos.pages.update(
      id,
      { status: "published", data: qna("diganti") },
      ctx.actor,
    );
    expect(updated.status).toBe("published");
    expect(updated.data).toEqual(qna("diganti"));
    await clear("shipping", "items");
  });

  it("unik per page+section hanya untuk baris aktif (partial unique)", async () => {
    await clear("returns", "items");
    const first = crypto.randomUUID();
    await ctx.repos.pages.create(
      { id: first, page: "returns", section: "items", status: "draft", data: qna("a") },
      ctx.actor,
    );
    expect(
      await rejectionOf(
        ctx.repos.pages.create(
          {
            id: crypto.randomUUID(),
            page: "returns",
            section: "items",
            status: "draft",
            data: qna("b"),
          },
          ctx.actor,
        ),
      ),
    ).toBeInstanceOf(Error);

    // Setelah soft delete, kombinasi yang sama boleh dibuat lagi dan baris lama tak terbaca.
    await clear("returns", "items");
    expect(await ctx.repos.pages.findById(first)).toBeNull();
    const second = crypto.randomUUID();
    await ctx.repos.pages.create(
      { id: second, page: "returns", section: "items", status: "draft", data: qna("c") },
      ctx.actor,
    );
    expect((await ctx.repos.pages.findByPageSection("returns", "items"))?.id).toBe(second);
    await clear("returns", "items");
  });
});
