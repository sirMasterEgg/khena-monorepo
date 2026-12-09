import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { type OrderSetup, setupOrders } from "../../../tests/helpers/order-setup";
import { BusinessRuleError, ForbiddenError, NotFoundError } from "../../domain/shared/errors";

const guestCtx = { actor: { kind: "guest" as const, email: "budi@example.com" }, requestId: "r" };
const webhookCtx = {
  actor: { kind: "webhook" as const, provider: "midtrans" as const },
  requestId: "rw",
};

async function placeOrder(s: OrderSetup, quantity = 2, userId: string | null = null) {
  const result = await s.checkout.execute(
    { ...s.buyer, userId, items: [{ sku: "KURSI-001-BLK", quantity }] },
    guestCtx,
  );
  const order = s.orders.orders.find((o) => o.invoiceNumber === result.invoiceNumber);
  if (!order) throw new Error("order tidak ditemukan");
  return { result, order };
}

describe("HandlePaymentNotificationUseCase", () => {
  it("signature salah → ForbiddenError (403) dan order tidak berubah", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    const bad = {
      ...s.notification(result.invoiceNumber, result.total, "settlement"),
      signature_key: "salah",
    };
    const error = await s.notify.execute(bad, webhookCtx).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenError);
    expect((error as Error).message).toBe("invalid signature");
    expect(order.paymentStatus).toBe("unpaid");
  });

  it("status yang diabaikan (pending/capture challenge) → handled false tanpa menyentuh DB", async () => {
    const s = await setupOrders();
    const { result } = await placeOrder(s);
    expect(
      await s.notify.execute(
        s.notification(result.invoiceNumber, result.total, "pending"),
        webhookCtx,
      ),
    ).toEqual({ handled: false });
    expect(
      await s.notify.execute(
        s.notification(result.invoiceNumber, result.total, "capture", {
          fraud_status: "challenge",
        }),
        webhookCtx,
      ),
    ).toEqual({ handled: false });
    expect(s.orders.locked).toHaveLength(0);
  });

  it("settlement → paid dengan paidAt, payment_type, dan actor midtrans; dikirim dua kali tetap idempoten", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    const note = s.notification(result.invoiceNumber, result.total, "settlement", {
      payment_type: "bank_transfer",
    });
    expect(await s.notify.execute(note, webhookCtx)).toEqual({ handled: true });
    expect(order).toMatchObject({
      paymentStatus: "paid",
      status: "pending",
      paymentType: "bank_transfer",
      updatedBy: "midtrans",
    });
    expect(order.paidAt).toEqual(new Date("2026-12-09T10:00:00.000Z"));
    const snapshot = JSON.stringify(order);
    s.clock.advance(60_000);
    expect(await s.notify.execute(note, webhookCtx)).toEqual({ handled: true });
    expect(JSON.stringify(order)).toBe(snapshot);
    expect(s.orders.locked).toEqual([result.invoiceNumber, result.invoiceNumber]);
  });

  it("capture + accept dianggap paid", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "capture", { fraud_status: "accept" }),
      webhookCtx,
    );
    expect(order.paymentStatus).toBe("paid");
  });

  it("expire → cancelled + stok kembali SEKALI walau dikirim dua kali", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s, 3);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(17);
    const note = s.notification(result.invoiceNumber, result.total, "expire");
    await s.notify.execute(note, webhookCtx);
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "expired",
      cancelReason: "payment expired",
    });
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    await s.notify.execute(note, webhookCtx);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(s.store.movements.filter((m) => m.reason === "order_cancel")).toHaveLength(1);
  });

  it("deny/cancel → failed dengan alasan payment failed", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    await s.notify.execute(s.notification(result.invoiceNumber, result.total, "deny"), webhookCtx);
    expect(order).toMatchObject({
      status: "cancelled",
      paymentStatus: "failed",
      cancelReason: "payment failed",
    });
  });

  it("expire sesudah order dibatalkan admin: stok tidak dikembalikan dua kali", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    await s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx());
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "expire"),
      webhookCtx,
    );
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(order.paymentStatus).toBe("expired");
  });

  it("pelunasan untuk order cancelled: order tidak diubah, error dicatat untuk refund manual", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "expire"),
      webhookCtx,
    );
    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "settlement"),
      webhookCtx,
    );
    expect(order).toMatchObject({ status: "cancelled", paymentStatus: "expired", paidAt: null });
    const logged = s.logger
      .entries("payment")
      .find((e) => e.message === "payment received for cancelled order, manual refund required");
    expect(logged?.level).toBe("error");
  });

  it("amount mismatch → BusinessRuleError dan log error; order tidak ada → 404", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    const error = await s.notify
      .execute(s.notification(result.invoiceNumber, result.total - 1, "settlement"), webhookCtx)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as Error).message).toBe("amount mismatch");
    expect(order.paymentStatus).toBe("unpaid");
    expect(s.logger.entries("payment").some((e) => e.message === "midtrans amount mismatch")).toBe(
      true,
    );
    const missing = await s.notify
      .execute(s.notification("WEB-209912-9999", 1000, "settlement"), webhookCtx)
      .catch((e: unknown) => e);
    expect(missing).toBeInstanceOf(NotFoundError);
  });
});

describe("TrackOrderUseCase, ListMyOrders, GetMyOrder", () => {
  it("track dengan token benar menampilkan status tanpa alamat/telepon; token salah atau invoice salah → 404 sama", async () => {
    const s = await setupOrders();
    const { result } = await placeOrder(s);
    const tracked = await s.track.execute({
      invoiceNumber: result.invoiceNumber,
      token: result.trackingToken,
    });
    expect(tracked).toMatchObject({
      invoiceNumber: result.invoiceNumber,
      status: "pending",
      paymentStatus: "unpaid",
      total: result.total,
      paymentUrl: result.redirectUrl,
    });
    expect(tracked.items).toHaveLength(1);
    expect(JSON.stringify(tracked)).not.toMatch(/Mawar|081234567890|budi@/i);

    const wrongToken = await s.track
      .execute({ invoiceNumber: result.invoiceNumber, token: "salah" })
      .catch((e: unknown) => e);
    const wrongInvoice = await s.track
      .execute({ invoiceNumber: "WEB-209912-0001", token: result.trackingToken })
      .catch((e: unknown) => e);
    expect((wrongToken as Error).message).toBe("order not found");
    expect((wrongInvoice as Error).message).toBe("order not found");
    expect(wrongToken).toBeInstanceOf(NotFoundError);
  });

  it("paymentUrl hanya selama pending + unpaid dan belum kedaluwarsa", async () => {
    const s = await setupOrders();
    const { result } = await placeOrder(s);
    const track = () =>
      s.track.execute({ invoiceNumber: result.invoiceNumber, token: result.trackingToken });
    expect((await track()).paymentUrl).not.toBeNull();
    s.clock.advance(24 * 60 * 60 * 1000 + 1);
    expect((await track()).paymentUrl).toBeNull();
    s.clock.advance(-1000);
    expect((await track()).paymentUrl).not.toBeNull();
    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "settlement"),
      webhookCtx,
    );
    expect((await track()).paymentUrl).toBeNull();
  });

  it("riwayat user: hanya milik user itu, terbaru dulu, dengan itemCount; detail milik orang lain → 404", async () => {
    const s = await setupOrders();
    const first = await placeOrder(s, 2, "u-1");
    s.clock.advance(1000);
    const second = await placeOrder(s, 3, "u-1");
    await placeOrder(s, 1, "u-2");
    await placeOrder(s, 1, null);
    const list = await s.myList.execute({ userId: "u-1", page: 1, limit: 10 });
    expect(list.items.map((o) => [o.invoiceNumber, o.itemCount])).toEqual([
      [second.result.invoiceNumber, 3],
      [first.result.invoiceNumber, 2],
    ]);
    expect(list.total).toBe(2);
    const detail = await s.myGet.execute({
      userId: "u-1",
      invoiceNumber: first.result.invoiceNumber,
    });
    expect(detail.shipping).toMatchObject({
      recipientName: "Budi",
      city: "Bandung",
      postalCode: "40115",
    });
    await expect(
      s.myGet.execute({ userId: "u-2", invoiceNumber: first.result.invoiceNumber }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      s.myGet.execute({ userId: "u-1", invoiceNumber: "WEB-209912-0001" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("use case admin order", () => {
  it("list memfilter status, pembayaran, pencarian, dan rentang tanggal inklusif (UTC)", async () => {
    const s = await setupOrders();
    const a = await placeOrder(s, 1);
    s.clock.advance(2 * 24 * 60 * 60 * 1000);
    const b = await placeOrder(s, 1, "u-1");
    await s.notify.execute(
      s.notification(b.result.invoiceNumber, b.result.total, "settlement"),
      webhookCtx,
    );
    const list = (extra: object = {}) => s.adminList.execute({ page: 1, limit: 10, ...extra });
    expect((await list()).items.map((o) => o.invoiceNumber)).toEqual([
      b.result.invoiceNumber,
      a.result.invoiceNumber,
    ]);
    expect(
      (await list({ paymentStatus: "paid" })).items.map((o) => [o.invoiceNumber, o.isGuest]),
    ).toEqual([[b.result.invoiceNumber, false]]);
    expect((await list({ status: "cancelled" })).total).toBe(0);
    expect((await list({ search: "WEB-202612-0001" })).total).toBe(1);
    expect((await list({ search: "BUDI@" })).total).toBe(2);
    expect(
      (await list({ dateFrom: "2026-12-09", dateTo: "2026-12-09" })).items.map(
        (o) => o.invoiceNumber,
      ),
    ).toEqual([a.result.invoiceNumber]);
    expect((await list({ dateFrom: "2026-12-11" })).items.map((o) => o.invoiceNumber)).toEqual([
      b.result.invoiceNumber,
    ]);
    await expect(list({ dateFrom: "kemarin" })).rejects.toThrow("invalid date");
  });

  it("get mengembalikan detail lengkap dan 404", async () => {
    const s = await setupOrders();
    const { order } = await placeOrder(s);
    const detail = await s.adminGet.execute({ id: order.id });
    expect(detail).toMatchObject({
      buyer: { email: "budi@example.com", userId: null },
      shipping: { address: "Jl. Mawar 1" },
      createdBy: "guest:budi@example.com",
    });
    await expect(s.adminGet.execute({ id: "nope" })).rejects.toBeInstanceOf(NotFoundError);
  });

  it("update status: unpaid hanya boleh cancelled, paid → processing → shipped wajib resi → completed", async () => {
    const s = await setupOrders();
    const { result, order } = await placeOrder(s);
    const error = await s.updateStatus
      .execute({ id: order.id, status: "processing" }, adminCtx())
      .catch((e: unknown) => e);
    expect((error as Error).message).toBe("unpaid order can only be cancelled");

    await s.notify.execute(
      s.notification(result.invoiceNumber, result.total, "settlement"),
      webhookCtx,
    );
    expect(
      (
        await s.updateStatus.execute(
          { id: order.id, status: "processing", adminNote: "Dikemas" },
          adminCtx("a-1"),
        )
      ).status,
    ).toBe("processing");
    expect(order).toMatchObject({ adminNote: "Dikemas", updatedBy: "admin:a-1" });
    await expect(
      s.updateStatus.execute({ id: order.id, status: "shipped" }, adminCtx()),
    ).rejects.toThrow("tracking number is required");
    const shipped = await s.updateStatus.execute(
      { id: order.id, status: "shipped", trackingNumber: " JNE12345 " },
      adminCtx(),
    );
    expect(shipped).toMatchObject({ status: "shipped", trackingNumber: "JNE12345" });
    expect(
      (await s.updateStatus.execute({ id: order.id, status: "completed" }, adminCtx())).status,
    ).toBe("completed");
    await expect(
      s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx()),
    ).rejects.toThrow("cannot change status from completed to cancelled");
    expect(s.orders.locked.length).toBeGreaterThan(0);
  });

  it("cancel mengembalikan stok; cancel order paid diizinkan dengan log warn refund manual", async () => {
    const s = await setupOrders();
    const unpaid = await placeOrder(s, 4);
    const cancelled = await s.updateStatus.execute(
      { id: unpaid.order.id, status: "cancelled", adminNote: "Pembeli minta batal" },
      adminCtx("a-2"),
    );
    expect(cancelled).toMatchObject({
      status: "cancelled",
      cancelReason: "cancelled by admin",
      adminNote: "Pembeli minta batal",
      paymentStatus: "unpaid",
    });
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
    expect(s.store.movements.at(-1)).toMatchObject({
      reason: "order_cancel",
      quantity: 4,
      createdBy: "admin:a-2",
    });

    const paid = await placeOrder(s, 1);
    await s.notify.execute(
      s.notification(paid.result.invoiceNumber, paid.result.total, "settlement"),
      webhookCtx,
    );
    await s.updateStatus.execute({ id: paid.order.id, status: "cancelled" }, adminCtx());
    expect(paid.order).toMatchObject({ status: "cancelled", paymentStatus: "paid" });
    expect(
      s.logger
        .entries("order")
        .some(
          (e) => e.level === "warn" && e.message === "paid order cancelled, manual refund required",
        ),
    ).toBe(true);
    await expect(
      s.updateStatus.execute({ id: "nope", status: "cancelled" }, adminCtx()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
