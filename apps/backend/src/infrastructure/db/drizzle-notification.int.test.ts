import { afterAll, describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { createIntegrationContext, unique } from "../../../tests/helpers/int-context";
import { createProductFixture } from "../../../tests/helpers/int-fixtures";
import { appendStockMovements } from "../../application/catalog/stock-movements";
import type { PublishedNotification } from "../../application/ports/notification-hub.port";
import { orderPaidNotification } from "../../domain/notification/notification";
import { InMemoryNotificationHub } from "../notification/in-memory-notification-hub";
import { UuidV7IdGenerator } from "../system/uuid-v7-id-generator";
import { DrizzleUnitOfWork } from "./drizzle-unit-of-work";
import { administrators, roles } from "./schema";

const ctx = createIntegrationContext();
afterAll(() => ctx.pool.end());

const ids = () => Bun.randomUUIDv7();
const audit = { createdBy: "system", updatedBy: "system" };

function setupUnitOfWork() {
  const hub = new InMemoryNotificationHub(new InMemoryLogger());
  const published: PublishedNotification[] = [];
  hub.subscribe((n) => published.push(n));
  return { uow: new DrizzleUnitOfWork(ctx.db, hub), published };
}

const notification = () =>
  orderPaidNotification(ids(), { id: ids(), invoiceNumber: `T-${unique()}`, buyerName: "Budi" });

async function admin() {
  const tag = unique();
  const roleId = ids();
  await ctx.db.insert(roles).values({ id: roleId, name: `Notif ${tag}`, ...audit });
  const id = ids();
  const createdAt = new Date();
  await ctx.db.insert(administrators).values({
    id,
    name: "Admin",
    email: `notif-${tag}@khena.test`,
    roleId,
    createdAt,
    ...audit,
  });
  return {
    administratorId: id,
    permissions: ["order.read" as const],
    adminCreatedAt: createdAt,
    since: new Date(createdAt.getTime() - 24 * 60 * 60 * 1000),
  };
}

describe("notifikasi (DB)", () => {
  it("work yang melempar: tidak ada baris dan tidak ada publish", async () => {
    const { uow, published } = setupUnitOfWork();
    const scope = await admin();
    const n = notification();
    const error = await uow
      .run(async (repos) => {
        await repos.notifications.create(n, ctx.actor);
        throw new Error("batal");
      })
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("batal");
    expect(published).toEqual([]);
    expect(await ctx.repos.notifications.markRead(n.id, scope, new Date(), ctx.actor)).toBeNull();
  });

  it("sukses: satu publish, baru setelah commit", async () => {
    const { uow, published } = setupUnitOfWork();
    const scope = await admin();
    const n = notification();
    await uow.run(async (repos) => {
      await repos.notifications.create(n, ctx.actor);
      expect(published).toEqual([]);
    });
    expect(published.map((p) => p.id)).toEqual([n.id]);
    const list = await ctx.repos.notifications.listForAdmin({ ...scope, page: 1, limit: 50 });
    expect(list.items.find((row) => row.id === n.id)).toMatchObject({
      title: "New paid order",
      readAt: null,
    });
  });

  it("scope, status baca per admin, mark read idempoten, dan mark all", async () => {
    const { uow } = setupUnitOfWork();
    const older = notification();
    await uow.run((repos) => repos.notifications.create(older, ctx.actor));
    await Bun.sleep(5);
    const first = await admin();
    const second = await admin();
    const mine = [notification(), notification()];
    for (const n of mine) {
      await uow.run((repos) => repos.notifications.create(n, ctx.actor));
    }
    const repo = ctx.repos.notifications;
    const idsFor = async (scope: typeof first) =>
      (await repo.listForAdmin({ ...scope, page: 1, limit: 100 })).items.map((row) => row.id);

    // Yang dibuat sebelum akun admin tidak terlihat; tanpa permission tidak terlihat apa pun.
    expect(await idsFor(first)).not.toContain(older.id);
    expect(await idsFor(first)).toEqual(expect.arrayContaining(mine.map((n) => n.id)));
    expect(await idsFor({ ...first, permissions: [] })).toEqual([]);
    expect(await repo.countUnread({ ...first, permissions: [] })).toBe(0);
    expect(await idsFor({ ...first, since: new Date(Date.now() + 60_000) })).toEqual([]);

    const unread = await repo.countUnread(first);
    const otherUnread = await repo.countUnread(second);
    const target = mine[0]?.id ?? "";
    const readAt = new Date("2026-12-09T10:00:00.000Z");
    expect(await repo.markRead(target, first, readAt, ctx.actor)).toEqual({ readAt });
    expect(await repo.markRead(target, first, new Date(), ctx.actor)).toEqual({ readAt });
    expect(await repo.countUnread(first)).toBe(unread - 1);
    expect(await repo.countUnread(second)).toBe(otherUnread);

    expect(await repo.markAllRead(first, new Date(), ctx.actor)).toBe(unread - 1);
    expect(await repo.countUnread(first)).toBe(0);
    expect(await repo.markAllRead(first, new Date(), ctx.actor)).toBe(0);
    expect(await repo.countUnread(second)).toBe(otherUnread);
  });
});

describe("notifikasi stok (DB)", () => {
  const movement = (variantId: string, quantity: number) => ({
    id: ids(),
    variantId,
    quantity,
    reason: "adjustment" as const,
    referenceId: null,
    note: null,
  });

  it("mutasi yang di-rollback tidak meninggalkan notifikasi; yang commit membuat stock_out, juga untuk varian terhapus", async () => {
    const { uow, published } = setupUnitOfWork();
    const { product, variants } = await createProductFixture(ctx);
    const variant = variants[0];
    if (!variant) throw new Error("fixture");
    const generator = new UuidV7IdGenerator();
    const append = (quantity: number, fail = false) =>
      uow.run(async (repos) => {
        await appendStockMovements(repos, [movement(variant.id, quantity)], ctx, generator);
        if (fail) throw new Error("batal");
      });

    await append(1);
    await append(-1, true).catch(() => undefined);
    expect(published).toEqual([]);
    await ctx.repos.variants.softDelete(variant.id, ctx.actor);
    expect((await ctx.repos.stock.alertInfo([variant.id])).get(variant.id)).toEqual({
      sku: variant.sku,
      productName: product.name,
      minStockAlert: 0,
    });
    await append(-1);
    expect(published.map((n) => [n.type, n.body])).toEqual([
      ["stock_out", `${product.name} (${variant.sku}) is out of stock`],
    ]);
  });
});
