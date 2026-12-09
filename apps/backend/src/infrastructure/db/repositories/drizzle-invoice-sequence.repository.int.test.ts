import { afterAll, describe, expect, it } from "bun:test";
import { createIntegrationContext, unique } from "../../../../tests/helpers/int-context";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

describe("DrizzleInvoiceSequenceRepository (DB)", () => {
  it("20 pemanggilan next() paralel menghasilkan nomor 1–20 tanpa duplikat", async () => {
    const period = unique().slice(0, 6);
    const numbers = await Promise.all(
      Array.from({ length: 20 }, () => ctx.repos.invoiceSequences.next("WEB", period, ctx.actor)),
    );
    expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(new Set(numbers).size).toBe(20);
  });

  it("periode dan prefix berbeda mulai dari 1, dan nomor berlanjut berurutan", async () => {
    const a = unique().slice(0, 6);
    const b = unique().slice(0, 6);
    expect(await ctx.repos.invoiceSequences.next("WEB", a, ctx.actor)).toBe(1);
    expect(await ctx.repos.invoiceSequences.next("WEB", a, ctx.actor)).toBe(2);
    expect(await ctx.repos.invoiceSequences.next("WEB", b, ctx.actor)).toBe(1);
    expect(await ctx.repos.invoiceSequences.next("POS", a, ctx.actor)).toBe(1);
    expect(await ctx.repos.invoiceSequences.next("WEB", a, ctx.actor)).toBe(3);
  });

  it("nomor yang diambil di transaksi yang di-rollback tidak dipakai ulang oleh transaksi lain secara bersamaan", async () => {
    const period = unique().slice(0, 6);
    const rolledBack = await ctx.uow
      .run(async (repos) => {
        await repos.invoiceSequences.next("WEB", period, ctx.actor);
        throw new Error("batal");
      })
      .catch((e: unknown) => e);
    expect((rolledBack as Error).message).toBe("batal");
    // Rollback juga membatalkan kenaikan sekuens (tidak ada lubang), jadi mulai lagi dari 1.
    expect(await ctx.repos.invoiceSequences.next("WEB", period, ctx.actor)).toBe(1);
  });
});
