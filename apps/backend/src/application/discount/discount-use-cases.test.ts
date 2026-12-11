import { describe, expect, it } from "bun:test";
import { adminCtx } from "../../../tests/helpers/contexts";
import { setupOrders } from "../../../tests/helpers/order-setup";
import { BusinessRuleError, ConflictError, NotFoundError } from "../../domain/shared/errors";
import { ValidatePromoUseCase } from "../promo/evaluate-promo-for-cart";
import {
  CreateDiscountUseCase,
  DeleteDiscountUseCase,
  DiscountStatsUseCase,
  GetDiscountUseCase,
  ListDiscountsUseCase,
  UpdateDiscountUseCase,
} from "./discount-use-cases";

async function setup() {
  const s = await setupOrders();
  const { discounts, customers } = s.access;
  const ids = { next: () => crypto.randomUUID() };
  const product = s.access.catalogStore.products.find((p) => p.name === "Kursi Gamma");
  if (!product) throw new Error("fixture");
  return {
    ...s,
    discounts,
    customers,
    product,
    create: new CreateDiscountUseCase({ discounts, ids, clock: s.clock }),
    list: new ListDiscountsUseCase({ discounts, clock: s.clock }),
    get: new GetDiscountUseCase({ discounts, clock: s.clock }),
    update: new UpdateDiscountUseCase({ discounts, clock: s.clock }),
    remove: new DeleteDiscountUseCase({ discounts }),
    stats: new DiscountStatsUseCase({ discounts, clock: s.clock }),
    validate: new ValidatePromoUseCase({
      variants: s.access.variants,
      discounts,
      customers,
      newsletter: s.access.newsletter,
      clock: s.clock,
    }),
  };
}

const base = {
  code: " hemat10 ",
  discountType: "percentage" as const,
  discountValue: 10,
  appliesToType: "all_products" as const,
  startDate: "2026-12-01T00:00:00.000Z",
  endDate: "2026-12-31T00:00:00.000Z",
  status: "active" as const,
};
const cart = [{ sku: "KURSI-001-BLK", quantity: 2 }];
const guest = { actor: { kind: "guest" as const, email: "budi@example.com" }, requestId: "r" };

describe("CreateDiscountUseCase", () => {
  it("kode disimpan uppercase dan ter-trim, status turunan active, actor admin", async () => {
    const s = await setup();
    const created = await s.create.execute(base, adminCtx("a-1"));
    expect(created).toMatchObject({
      code: "HEMAT10",
      used: 0,
      displayStatus: "active",
      targetName: null,
      createdBy: "admin:a-1",
    });
  });

  it("kode duplikat (beda huruf) → 409", async () => {
    const s = await setup();
    await s.create.execute(base, adminCtx());
    const error = await s.create
      .execute({ ...base, code: "Hemat10" }, adminCtx())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as Error).message).toBe("discount code already exists");
  });

  it("aturan tanggal dan nilai ditolak 400 dengan pesan lama", async () => {
    const s = await setup();
    const fail = (over: object) =>
      s.create.execute({ ...base, ...over }, adminCtx()).then(
        () => new Error("tidak melempar"),
        (e: unknown) => e as Error,
      );
    expect((await fail({ endDate: base.startDate })).message).toBe(
      "end date must be after start date",
    );
    expect(await fail({ discountValue: 101 })).toBeInstanceOf(BusinessRuleError);
    expect((await fail({ discountType: "fixed_amount", discountValue: 0 })).message).toBe(
      "fixed amount value must be greater than 0",
    );
  });

  it("free_shipping memaksa nilai 0", async () => {
    const s = await setup();
    const created = await s.create.execute(
      { ...base, discountType: "free_shipping", discountValue: 25 },
      adminCtx(),
    );
    expect(created.discountValue).toBe(0);
  });

  it("sasaran entitas: id wajib, harus ada, dan targetName terisi; scope melarang id", async () => {
    const s = await setup();
    const fail = (over: object) =>
      s.create.execute({ ...base, ...over }, adminCtx()).then(
        () => new Error("tidak melempar"),
        (e: unknown) => e as Error,
      );
    expect((await fail({ appliesToType: "product" })).message).toBe(
      "applies_to_id is required for this target type",
    );
    expect((await fail({ appliesToId: s.product.id })).message).toBe(
      "applies_to_id is not allowed for this target type",
    );
    const missing = await fail({ appliesToType: "category", appliesToId: "nope" });
    expect(missing).toBeInstanceOf(NotFoundError);
    expect(missing.message).toBe("category not found");

    const created = await s.create.execute(
      { ...base, appliesToType: "product", appliesToId: s.product.id },
      adminCtx(),
    );
    expect(created.targetName).toBe("Kursi Gamma");
  });
});

describe("list, get, update, delete, stats", () => {
  it("status scheduled, expired, inactive dihitung dari tanggal dan bisa difilter", async () => {
    const s = await setup();
    await s.create.execute({ ...base, code: "AKTIF" }, adminCtx());
    await s.create.execute(
      { ...base, code: "NANTI", startDate: "2026-12-20T00:00:00.000Z" },
      adminCtx(),
    );
    await s.create.execute(
      {
        ...base,
        code: "LEWAT",
        startDate: "2026-11-01T00:00:00.000Z",
        endDate: "2026-12-01T00:00:00.000Z",
      },
      adminCtx(),
    );
    await s.create.execute({ ...base, code: "MATI", status: "inactive" }, adminCtx());
    const all = await s.list.execute({ page: 1, limit: 20 });
    expect(Object.fromEntries(all.items.map((d) => [d.code, d.displayStatus]))).toEqual({
      AKTIF: "active",
      NANTI: "scheduled",
      LEWAT: "expired",
      MATI: "inactive",
    });
    for (const status of ["active", "scheduled", "expired", "inactive"] as const) {
      expect((await s.list.execute({ page: 1, limit: 20, status })).total).toBe(1);
    }
    expect((await s.list.execute({ page: 1, limit: 20, search: "akt" })).items[0]?.code).toBe(
      "AKTIF",
    );
  });

  it("get 404, update merge dan validasi terhadap nilai gabungan", async () => {
    const s = await setup();
    await expect(s.get.execute({ id: "nope" })).rejects.toBeInstanceOf(NotFoundError);
    const d = await s.create.execute(base, adminCtx());
    const updated = await s.update.execute(
      { id: d.id, code: "baru", usageLimit: 5 },
      adminCtx("a-2"),
    );
    expect(updated).toMatchObject({
      code: "BARU",
      usageLimit: 5,
      updatedBy: "admin:a-2",
      discountValue: 10,
    });
    // endDate diubah lebih awal dari startDate lama → ditolak.
    await expect(
      s.update.execute({ id: d.id, endDate: "2026-11-01T00:00:00.000Z" }, adminCtx()),
    ).rejects.toThrow("end date must be after start date");
    // Ganti tipe menjadi free_shipping memaksa nilai 0.
    expect(
      (await s.update.execute({ id: d.id, discountType: "free_shipping" }, adminCtx()))
        .discountValue,
    ).toBe(0);
  });

  it("update: kode milik diskon lain → 409; kode sendiri boleh", async () => {
    const s = await setup();
    const a = await s.create.execute({ ...base, code: "A1" }, adminCtx());
    await s.create.execute({ ...base, code: "B1" }, adminCtx());
    await expect(s.update.execute({ id: a.id, code: "b1" }, adminCtx())).rejects.toThrow(
      "discount code already exists",
    );
    expect((await s.update.execute({ id: a.id, code: "a1" }, adminCtx())).code).toBe("A1");
  });

  it("delete: soft delete, kode bisa dipakai lagi", async () => {
    const s = await setup();
    const d = await s.create.execute(base, adminCtx());
    expect(await s.remove.execute({ id: d.id }, adminCtx())).toEqual({ id: d.id });
    await expect(s.get.execute({ id: d.id })).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.remove.execute({ id: d.id }, adminCtx())).rejects.toBeInstanceOf(NotFoundError);
    expect((await s.create.execute(base, adminCtx())).code).toBe("HEMAT10");
  });

  it("stats: hitung status, pemakaian non-cancelled, dan revenue impact", async () => {
    const s = await setup();
    const d = await s.create.execute(
      { ...base, code: "PROMO", endDate: "2026-12-12T00:00:00.000Z" },
      adminCtx(),
    );
    await s.create.execute(
      { ...base, code: "NANTI", startDate: "2026-12-20T00:00:00.000Z" },
      adminCtx(),
    );
    await s.checkout.execute({ ...s.buyer, userId: null, promoCode: "promo", items: cart }, guest);
    const stats = await s.stats.execute();
    expect(stats).toMatchObject({
      totalActiveDiscounts: 1,
      totalExpiringSoon: 1,
      totalRedemptions: 1,
      totalRevenueImpact: 150_000,
      statusCounts: { all: 2, active: 1, scheduled: 1, expired: 0, inactive: 0 },
    });
    expect((await s.get.execute({ id: d.id })).used).toBe(1);
  });
});

describe("ValidatePromoUseCase", () => {
  it("mengembalikan bentuk PromoValidationResult", async () => {
    const s = await setup();
    await s.create.execute(base, adminCtx());
    expect(await s.validate.execute({ code: "hemat10", items: cart, userId: null }, guest)).toEqual(
      {
        code: "HEMAT10",
        discountType: "percentage",
        discountValue: 10,
        subtotal: 1_500_000,
        eligibleSubtotal: 1_500_000,
        discountAmount: 150_000,
        freeShipping: false,
      },
    );
  });

  it("kode tidak ada → 400 promo code not found; tidak membuat customer", async () => {
    const s = await setup();
    await expect(
      s.validate.execute({ code: "X", items: cart, userId: "u-1" }, guest),
    ).rejects.toThrow("promo code not found");
    expect(s.customers.rows).toHaveLength(0);
  });

  it("sasaran product, category, dan collection dihitung dari harga varian", async () => {
    const s = await setup();
    await s.create.execute(
      { ...base, code: "PROD", appliesToType: "product", appliesToId: s.product.id },
      adminCtx(),
    );
    await s.create.execute(
      { ...base, code: "CAT", appliesToType: "category", appliesToId: s.product.categoryId },
      adminCtx(),
    );
    const store = s.access.catalogStore;
    const at = new Date();
    const collection = {
      id: crypto.randomUUID(),
      name: "Koleksi",
      slug: "koleksi",
      description: null,
      coverMediaId: null,
      bannerMediaId: null,
      status: "published" as const,
      createdAt: at,
      createdBy: "system",
      updatedAt: at,
      updatedBy: "system",
      deletedBy: null,
    };
    store.collections.push(collection);
    store.collectionItems.push({
      id: "ci-1",
      collectionId: collection.id,
      variantId: s.kursiBlk.id,
      sortOrder: 0,
      createdAt: new Date(),
      createdBy: "system",
      updatedAt: new Date(),
      updatedBy: "system",
      deletedBy: null,
    });
    await s.create.execute(
      { ...base, code: "COLL", appliesToType: "collection", appliesToId: collection.id },
      adminCtx(),
    );
    for (const code of ["PROD", "CAT", "COLL"]) {
      expect(
        (await s.validate.execute({ code, items: cart, userId: null }, guest)).eligibleSubtotal,
      ).toBe(1_500_000);
    }
  });

  it("sasaran customer berlaku untuk user yang tertaut ke customer itu", async () => {
    const s = await setup();
    const customer = s.customers.seed({
      name: "Budi",
      email: "budi@example.com",
      phone: "0811",
      userId: "u-1",
    });
    await s.create.execute(
      { ...base, code: "VIPKU", appliesToType: "customer", appliesToId: customer.id },
      adminCtx(),
    );
    expect(
      (await s.validate.execute({ code: "VIPKU", items: cart, userId: "u-1" }, guest))
        .discountAmount,
    ).toBe(150_000);
    await expect(
      s.validate.execute({ code: "VIPKU", items: cart, userId: null }, guest),
    ).rejects.toThrow("promo code is not applicable to this order");
  });
});

describe("sasaran vip_customer dan newsletter_subscribers", () => {
  const notApplicable = "promo code is not applicable to this order";

  async function targeted(appliesToType: "vip_customer" | "newsletter_subscribers") {
    const s = await setup();
    await s.create.execute({ ...base, code: "KHUSUS", appliesToType }, adminCtx());
    const run = (userId: string | null, email?: string) =>
      s.validate.execute({ code: "KHUSUS", items: cart, userId, email }, guest);
    const subscribe = (id: string, email: string) =>
      s.access.newsletter.createIfAbsent({ id, email, source: "footer" }, guest.actor);
    return { ...s, run, subscribe };
  }

  it("vip: guest ditolak; user login dengan LTV >= 100 juta berlaku; di bawah ambang ditolak", async () => {
    const s = await targeted("vip_customer");
    s.customers.seed({
      name: "Vina",
      email: "vina@example.com",
      phone: "0812",
      userId: "u-vip",
      lifetimeValue: 100_000_000,
    });
    s.customers.seed({
      name: "Rudi",
      email: "rudi@example.com",
      phone: "0813",
      userId: "u-biasa",
      lifetimeValue: 99_999_999,
    });
    await expect(s.run(null, "vina@example.com")).rejects.toThrow(notApplicable);
    await expect(s.run("u-biasa")).rejects.toThrow(notApplicable);
    await expect(s.run("u-tanpa-customer")).rejects.toThrow(notApplicable);
    expect((await s.run("u-vip")).discountAmount).toBe(150_000);
  });

  it("newsletter: email terdaftar berlaku walau beda huruf dan spasi", async () => {
    const s = await targeted("newsletter_subscribers");
    await s.subscribe("n-1", "langganan@example.com");
    expect((await s.run(null, " Langganan@Example.COM ")).discountAmount).toBe(150_000);
    await expect(s.run(null, "lain@example.com")).rejects.toThrow(notApplicable);
  });

  it("newsletter: tanpa email atau subscriber yang sudah dihapus ditolak", async () => {
    const s = await targeted("newsletter_subscribers");
    await s.subscribe("n-1", "hapus@example.com");
    await expect(s.run(null)).rejects.toThrow(notApplicable);
    await s.access.newsletter.softDelete("n-1");
    await expect(s.run(null, "hapus@example.com")).rejects.toThrow(notApplicable);
  });

  it("sasaran lain tidak membaca customer maupun newsletter", async () => {
    const s = await setup();
    await s.create.execute(base, adminCtx());
    const reads: string[] = [];
    s.customers.findById = async () => {
      reads.push("customer");
      return null;
    };
    s.access.newsletter.isSubscribed = async () => {
      reads.push("newsletter");
      return false;
    };
    await s.validate.execute(
      { code: "HEMAT10", items: cart, userId: null, email: "budi@example.com" },
      guest,
    );
    expect(reads).toEqual([]);
  });

  it("checkout guest dengan email subscriber: promo berlaku dan discount_amount tersimpan", async () => {
    const s = await targeted("newsletter_subscribers");
    // Email form checkout `Budi@Example.com`, subscriber disimpan lowercase.
    await s.subscribe("n-1", "budi@example.com");
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: "KHUSUS", items: cart },
      guest,
    );
    expect(result.discountAmount).toBe(150_000);
    expect(s.orders.orders[0]).toMatchObject({ discountCode: "KHUSUS", discountAmount: 150_000 });
  });

  it("checkout guest dengan email lain: ditolak tanpa order", async () => {
    const s = await targeted("newsletter_subscribers");
    await expect(
      s.checkout.execute({ ...s.buyer, userId: null, promoCode: "KHUSUS", items: cart }, guest),
    ).rejects.toThrow(notApplicable);
    expect(s.orders.orders).toHaveLength(0);
  });
});

describe("checkout dengan promo", () => {
  it("percentage: total = subtotal - potongan + ongkir, snapshot kode, baris Midtrans negatif", async () => {
    const s = await setup();
    const d = await s.create.execute(base, adminCtx());
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: " hemat10", items: cart },
      guest,
    );
    // 2 × 6000 g → ongkir fake 39.000
    expect(result).toMatchObject({
      subtotal: 1_500_000,
      shippingAmount: 39_000,
      discountAmount: 150_000,
      total: 1_389_000,
    });
    expect(s.orders.orders[0]).toMatchObject({
      discountId: d.id,
      discountCode: "HEMAT10",
      discountAmount: 150_000,
      total: 1_389_000,
    });
    expect(s.access.discounts.locked).toEqual(["HEMAT10"]);
    const request = s.gateway.requests.at(-1);
    expect(request?.grossAmount).toBe(1_389_000);
    expect(request?.items.at(-1)).toMatchObject({
      id: "PROMO-HEMAT10",
      price: -150_000,
      quantity: 1,
    });
    expect(request?.items.reduce((sum, i) => sum + i.price * i.quantity, 0)).toBe(1_389_000);
  });

  it("fixed_amount melebihi subtotal eligible → potongan = subtotal eligible", async () => {
    const s = await setup();
    await s.create.execute(
      { ...base, discountType: "fixed_amount", discountValue: 9_000_000 },
      adminCtx(),
    );
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: "HEMAT10", items: cart },
      guest,
    );
    expect(result).toMatchObject({ discountAmount: 1_500_000, total: 39_000 });
  });

  it("free_shipping: potongan = ongkir sehingga total = subtotal", async () => {
    const s = await setup();
    await s.create.execute(
      { ...base, discountType: "free_shipping", discountValue: 0 },
      adminCtx(),
    );
    const result = await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: "HEMAT10", items: cart },
      guest,
    );
    expect(result).toMatchObject({
      shippingAmount: 39_000,
      discountAmount: 39_000,
      total: 1_500_000,
    });
  });

  it("tanpa promo: discountAmount 0 dan tidak ada baris promo", async () => {
    const s = await setup();
    const result = await s.checkout.execute({ ...s.buyer, userId: null, items: cart }, guest);
    expect(result.discountAmount).toBe(0);
    expect(s.gateway.requests.at(-1)?.items.map((i) => i.id)).toEqual([
      "KURSI-001-BLK",
      "SHIPPING",
    ]);
    expect(s.orders.orders[0]).toMatchObject({
      discountId: null,
      discountCode: null,
      discountAmount: 0,
    });
  });

  it("kode tidak valid ditolak sebelum ada order atau pengurangan stok", async () => {
    const s = await setup();
    await expect(
      s.checkout.execute({ ...s.buyer, userId: null, promoCode: "SALAH", items: cart }, guest),
    ).rejects.toThrow("promo code not found");
    expect(s.orders.orders).toHaveLength(0);
    expect(await s.stockOf(s.kursiBlk.id)).toBe(20);
  });

  it("batas pemakaian 1: checkout kedua ditolak; setelah order dibatalkan used berkurang dan bisa dipakai lagi", async () => {
    const s = await setup();
    const d = await s.create.execute({ ...base, usageLimit: 1 }, adminCtx());
    await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: "HEMAT10", items: cart },
      guest,
    );
    await expect(
      s.checkout.execute({ ...s.buyer, userId: null, promoCode: "HEMAT10", items: cart }, guest),
    ).rejects.toThrow("promo code usage limit reached");
    expect((await s.get.execute({ id: d.id })).used).toBe(1);

    const order = s.orders.orders[0];
    if (!order) throw new Error("fixture");
    await s.updateStatus.execute({ id: order.id, status: "cancelled" }, adminCtx());
    expect((await s.get.execute({ id: d.id })).used).toBe(0);
    await s.checkout.execute(
      { ...s.buyer, userId: null, promoCode: "HEMAT10", items: cart },
      guest,
    );
    expect(s.orders.orders).toHaveLength(2);
  });
});
