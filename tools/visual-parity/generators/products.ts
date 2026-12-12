import { CATEGORIES, categoryItem } from "./categories";
import { COLORS, FINISHES } from "./colors";
import { api, both, data, type FixtureSet, ISO, list, ok, writeScenario } from "./lib";
import { MEDIA_FILES, newFile, oldFile } from "./media";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

type Status = "published" | "draft" | "scheduled" | "archived";

export const CARE_INSTRUCTIONS = [
  { id: "care-1", instruction: "Wipe with a soft dry cloth" },
  { id: "care-2", instruction: "Avoid direct sunlight" },
  { id: "care-3", instruction: "Do not use abrasive cleaners" },
];

interface ProductSpec {
  id: string;
  name: string;
  baseSku: string;
  status: Status;
  category: number;
  daysAgo: number;
}

/** 14 produk: halaman 1 menampilkan 10, sisanya halaman 2. */
const PRODUCTS: ProductSpec[] = [
  ["Aurora Sofa", "SOFA001", "published", 0, 0],
  ["Nordic Coffee Table", "TABLE001", "published", 1, 1],
  ["Oslo Storage Cabinet", "STOR001", "draft", 2, 2],
  ["Luna Bed Frame", "BED001", "published", 3, 3],
  ["Haven Wardrobe", "WARD001", "scheduled", 4, 5],
  ["Cloud Sofa", "SOFA002", "published", 0, 7],
  ["Pine Coffee Table", "TABLE002", "archived", 1, 9],
  ["Birch Cabinet", "STOR002", "draft", 2, 12],
  ["Willow Bed Frame", "BED002", "published", 3, 15],
  ["Cedar Wardrobe", "WARD002", "published", 4, 20],
  ["Maple Sofa", "SOFA003", "published", 0, 25],
  ["Elm Coffee Table", "TABLE003", "draft", 1, 30],
  ["Ash Cabinet", "STOR003", "archived", 2, 40],
  ["Teak Bed Frame", "BED003", "published", 3, 50],
].map(([name, baseSku, status, category, daysAgo], i) => ({
  id: `prod-${i + 1}`,
  name: name as string,
  baseSku: baseSku as string,
  status: status as Status,
  category: category as number,
  daysAgo: daysAgo as number,
}));

const FIXED_NOW = new Date("2026-12-01T03:00:00Z").getTime();
const updatedAt = (p: ProductSpec) =>
  new Date(FIXED_NOW - p.daysAgo * 86_400_000 - 3_600_000).toISOString();

function categoryOf(p: ProductSpec) {
  const c = CATEGORIES[p.category];
  if (!c) throw new Error("category tidak ada");
  return { id: c.id, name: c.name };
}

function listItem(set: FixtureSet, p: ProductSpec) {
  if (set === "old") {
    return {
      id: p.id,
      name: p.name,
      baseSku: p.baseSku,
      status: p.status,
      description: "Comfortable and durable.",
      category: categoryOf(p),
      createdAt: updatedAt(p),
      updatedAt: updatedAt(p),
    };
  }
  return {
    id: p.id,
    name: p.name,
    slug: p.baseSku.toLowerCase(),
    baseSku: p.baseSku,
    status: p.status,
    category: categoryOf(p),
    variantCount: 3,
    totalStock: 20,
    minPrice: 2_500_000,
    maxPrice: 4_200_000,
    thumbnailUrl: null,
    updatedAt: updatedAt(p),
    updatedBy: "admin:adm-1",
  };
}

const stats = (items: ProductSpec[], total: number) => ({
  totalProducts: total,
  totalInventory: total === 0 ? 0 : 230,
  totalOutOfStock: total === 0 ? 0 : 2,
  totalPublished: items.filter((p) => p.status === "published").length,
  totalDraft: items.filter((p) => p.status === "draft").length,
  totalScheduled: items.filter((p) => p.status === "scheduled").length,
  totalArchived: items.filter((p) => p.status === "archived").length,
});

const img = (i: number) => {
  const f = MEDIA_FILES[i];
  if (!f) throw new Error("media fixture kurang");
  return f;
};

/** Tiga varian: SKU diawali base SKU + "-", dengan gambar dari media library. */
const VARIANTS = [
  {
    id: "var-1",
    suffix: "SAND",
    color: 0,
    price: 4_200_000,
    cost: 3_000_000,
    discount: 10,
    stock: 8,
  },
  {
    id: "var-2",
    suffix: "CHAR",
    color: 1,
    price: 3_900_000,
    cost: 2_800_000,
    discount: 0,
    stock: 0,
  },
  {
    id: "var-3",
    suffix: "IVORY",
    color: 2,
    price: 4_500_000,
    cost: 3_200_000,
    discount: 5,
    stock: 12,
  },
];

function colorOf(index: number) {
  const c = COLORS[index];
  if (!c) throw new Error("color tidak ada");
  return c;
}

function detail(set: FixtureSet) {
  const p = PRODUCTS[0];
  if (!p) throw new Error("produk kosong");
  const baseDescription = "A deep, comfortable three-seater sofa with a solid wood frame.";
  const materials = "Solid oak frame, linen blend upholstery";
  if (set === "old") {
    const dim = (w: number, d: number, h: number, kg: number, media: number | null) => ({
      width: w,
      depth: d,
      height: h,
      weight: kg,
      media: media === null ? null : oldFile(img(media)),
    });
    return {
      id: p.id,
      name: p.name,
      baseSku: p.baseSku,
      description: baseDescription,
      materials,
      status: p.status,
      lowStockAlert: 5,
      category: categoryOf(p),
      productDimension: dim(210, 95, 80, 42.5, 0),
      boxDimension: dim(220, 100, 90, 48, 1),
      careInstructions: CARE_INSTRUCTIONS.slice(0, 2),
      media: [oldFile(img(0)), oldFile(img(1))],
      variants: VARIANTS.map((v, i) => ({
        id: v.id,
        colorId: colorOf(v.color).id,
        detailProductSku: `${p.baseSku}-${v.suffix}`,
        price: v.price,
        discountPercent: v.discount,
        capitalPrice: v.cost,
        marketplacePrice: i === 0 ? 4_400_000 : null,
        visibility: i === 2 ? "hidden" : "visible",
        images: [oldFile(img(i % 2))],
      })),
    };
  }
  return {
    id: p.id,
    name: p.name,
    slug: p.baseSku.toLowerCase(),
    baseSku: p.baseSku,
    description: baseDescription,
    materials,
    status: p.status,
    category: categoryOf(p),
    weightGrams: 42_500,
    depthCm: 95,
    widthCm: 210,
    heightCm: 80,
    minStockAlert: 5,
    boxDimension: {
      widthCm: 220,
      depthCm: 100,
      heightCm: 90,
      weightGrams: 48_000,
      media: newFile(img(1)),
    },
    productDimensionMedia: newFile(img(0)),
    media: [newFile(img(0)), newFile(img(1))],
    careInstructions: CARE_INSTRUCTIONS.slice(0, 2).map((c, i) => ({ ...c, sortOrder: i })),
    variants: VARIANTS.map((v, i) => ({
      id: v.id,
      sku: `${p.baseSku}-${v.suffix}`,
      color: {
        id: colorOf(v.color).id,
        name: colorOf(v.color).name,
        hexCode: `#${colorOf(v.color).hex.toUpperCase()}`,
      },
      price: v.price,
      compareAtPrice: v.discount > 0 ? Math.round(v.price / (1 - v.discount / 100)) : null,
      discountPercent: v.discount,
      capitalPrice: v.cost,
      marketplacePrice: i === 0 ? 4_400_000 : null,
      visibility: i === 2 ? "hidden" : "visible",
      sortOrder: i,
      stock: v.stock,
      createdAt: ISO.a,
      updatedAt: ISO.a,
      ...AUDIT,
    })),
    images: VARIANTS.map((v, i) => ({
      id: `img-${i + 1}`,
      url: newFile(img(i % 2)).url,
      altText: null,
      variantId: v.id,
      mediaId: img(i % 2).id,
      sortOrder: 0,
    })),
    createdAt: ISO.a,
    updatedAt: ISO.a,
    ...AUDIT,
  };
}

function oldColor(c: (typeof COLORS)[number]) {
  const f = FINISHES[c.finish];
  if (!f) throw new Error("finish tidak ada");
  return {
    id: c.id,
    name: c.name,
    hexCode: c.hex,
    swatchPhoto: null,
    notes: c.notes,
    finishesId: f.id,
    finishes: { ...f, createdAt: ISO.a, updatedAt: ISO.a },
    createdAt: ISO.a,
    updatedAt: ISO.a,
  };
}

function newColor(c: (typeof COLORS)[number]) {
  const f = FINISHES[c.finish];
  if (!f) throw new Error("finish tidak ada");
  return {
    id: c.id,
    name: c.name,
    hexCode: `#${c.hex.toUpperCase()}`,
    finish: { id: f.id, name: f.name },
    swatch: null,
    notes: c.notes,
    createdAt: ISO.a,
    updatedAt: ISO.a,
    ...AUDIT,
  };
}

/** Endpoint pendukung (opsi dropdown) yang dipanggil list maupun editor. */
function lookups(set: FixtureSet) {
  const p = api(set);
  return {
    [`GET ${p}/categories`]: ok(
      list(
        CATEGORIES.map((c) => categoryItem(set, c)),
        { limit: 100 },
      ),
    ),
    [`GET ${p}/colors`]: ok(
      list(
        COLORS.map((c) => (set === "old" ? oldColor(c) : newColor(c))),
        { limit: 100 },
      ),
    ),
    [`GET ${p}/care-instructions`]:
      set === "old"
        ? ok(
            list(
              CARE_INSTRUCTIONS.map((c) => ({ ...c, createdAt: ISO.a, updatedAt: ISO.a })),
              { limit: 100 },
            ),
          )
        : ok(data(CARE_INSTRUCTIONS.map((c, i) => ({ ...c, sortOrder: i })))),
  };
}

function listScenario(set: FixtureSet, items: ProductSpec[], total: number) {
  const p = api(set);
  return {
    ...lookups(set),
    [`GET ${p}/products`]: ok(
      list(
        items.map((it) => listItem(set, it)),
        { page: 1, limit: 10, total },
      ),
    ),
    [`GET ${p}/products/stats`]: ok(data(stats(PRODUCTS, total))),
  };
}

function importResult(set: FixtureSet) {
  if (set === "old") {
    return {
      total: 2,
      successCount: 1,
      failedCount: 1,
      results: [
        { baseSku: "SOFA100", status: "success", productId: "prod-100" },
        { baseSku: "CHAIR200", status: "failed", error: "base sku already exists" },
      ],
    };
  }
  return {
    total: 2,
    success: 1,
    failed: 1,
    results: [
      { row: 2, baseSku: "SOFA100", status: "success", productId: "prod-100" },
      { row: 3, baseSku: "CHAIR200", status: "failed", error: "base sku already exists" },
    ],
  };
}

export function generateProducts(): void {
  both("products-list", (set) => listScenario(set, PRODUCTS.slice(0, 10), PRODUCTS.length));
  both("products-empty", (set) => ({
    ...listScenario(set, [], 0),
    [`GET ${api(set)}/products/stats`]: ok(data(stats([], 0))),
  }));
  both("products-import", (set) => ({
    ...listScenario(set, PRODUCTS.slice(0, 10), PRODUCTS.length),
    [`POST ${api(set)}/products/bulk`]: ok(data(importResult(set))),
  }));
  both("product-detail", (set) => ({
    ...lookups(set),
    [`GET ${api(set)}/products/:id`]: ok(data(detail(set))),
  }));
  // Hanya set baru: modal Duplicate tidak ada di app lama (regresi, K31).
  writeScenario("new", "products-duplicate", {
    ...listScenario("new", PRODUCTS.slice(0, 10), PRODUCTS.length),
    [`GET ${api("new")}/products/:id`]: ok(data(detail("new"))),
  });
  both("product-editor", (set) => ({
    ...lookups(set),
    [`GET ${api(set)}/products/:id`]: ok(data(detail(set))),
  }));
}
