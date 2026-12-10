/**
 * Data katalog untuk skenario webclient (landing, shop, kategori, koleksi).
 * Bentuk body sengaja memuat field website lama (`image`, `variants[].image`) dan monorepo
 * (`images`, `slug`, `category`, ...) sekaligus; masing-masing app mengabaikan field yang tidak dikenal.
 */
import { asset, type Fixture, list, ok } from "./lib";
import { ROOMS } from "./webclient-data";

interface ProductSeed {
  id: string;
  name: string;
  sku: string;
  image: string | null;
  price: number;
  discountPercent: number;
  stock: number;
  category: string;
}

export const PRODUCT_SEEDS: ProductSeed[] = [
  {
    id: "prod-1",
    name: "Alpha Sofa",
    sku: "SOFA-001",
    image: asset("sofa-1.png"),
    price: 4500000,
    discountPercent: 10,
    stock: 7,
    category: "sofa",
  },
  {
    id: "prod-2",
    name: "Beta Dining Table",
    sku: "DTBL-001",
    image: null,
    price: 2250000,
    discountPercent: 0,
    stock: 3,
    category: "dining-table",
  },
  {
    id: "prod-3",
    name: "Gamma Lounge Chair",
    sku: "LCHR-001",
    image: asset("sofa-1.png"),
    price: 750000,
    discountPercent: 0,
    stock: 0,
    category: "lounge-chair",
  },
  {
    id: "prod-4",
    name: "Delta Coffee Table",
    sku: "CTBL-001",
    image: asset("sofa-1.png"),
    price: 1800000,
    discountPercent: 25,
    stock: 12,
    category: "coffee-table",
  },
  {
    id: "prod-5",
    name: "Epsilon Bed Frame",
    sku: "BEDF-001",
    image: null,
    price: 6200000,
    discountPercent: 0,
    stock: 2,
    category: "bed-frame",
  },
  {
    id: "prod-6",
    name: "Zeta Dining Chair",
    sku: "DCHR-001",
    image: asset("sofa-1.png"),
    price: 950000,
    discountPercent: 0,
    stock: 20,
    category: "dining-chair",
  },
];

function categoryOf(slug: string) {
  for (const room of ROOMS) {
    const found = room.categories.find((c) => c.slug === slug);
    if (found) return found;
  }
  throw new Error(`kategori fixture tidak ada: ${slug}`);
}

export function summary(seed: ProductSeed) {
  return {
    id: seed.id,
    slug: seed.sku.toLowerCase(),
    name: seed.name,
    sku: seed.sku,
    baseSku: seed.sku,
    category: categoryOf(seed.category),
    image: seed.image,
    imageAlt: null,
    price: seed.price,
    discountPercent: seed.discountPercent,
    priceAfterDiscount: Math.round((seed.price * (100 - seed.discountPercent)) / 100),
    stock: seed.stock,
    inStock: seed.stock > 0,
  };
}

/** Detail minimal untuk `GET /api/products/id/:id` (section Designed for Life). */
export function featuredDetail(seed: ProductSeed) {
  return {
    id: seed.id,
    slug: seed.sku.toLowerCase(),
    name: seed.name,
    sku: seed.sku,
    description: "",
    category: categoryOf(seed.category),
    materialAndCare: { materials: null, careInstructions: [] },
    dimensions: {
      product: { width: null, depth: null, height: null, weight: null, image: null },
      box: { width: null, depth: null, height: null, weight: null, image: null },
    },
    media: seed.image ? [seed.image] : [],
    variants: [
      {
        id: `${seed.id}-v1`,
        sku: `${seed.sku}-A`,
        image: seed.image,
        images: seed.image ? [seed.image] : [],
        color: null,
        price: seed.price,
        discountPercent: seed.discountPercent,
        priceAfterDiscount: summary(seed).priceAfterDiscount,
        stock: seed.stock,
      },
    ],
  };
}

const p = (index: number): ProductSeed => {
  const seed = PRODUCT_SEEDS[index];
  if (!seed) throw new Error(`seed produk ${index} tidak ada`);
  return seed;
};

export const ALL_SUMMARIES = PRODUCT_SEEDS.map(summary);

/** Section CMS home yang terisi. Gambar hero berbentuk `{url, alt}` (bentuk yang dibaca website lama). */
export function homePageRows() {
  return [
    {
      id: "pg-main",
      page: "home",
      section: "mainHero",
      data: {
        eyebrow: "Autumn / Winter 2026",
        headline: "Quiet Rooms",
        image: { url: asset("sofa-1.png"), alt: "A quiet living room" },
        ctaLabel: "See the collection",
        ctaHref: "/collections",
      },
    },
    {
      id: "pg-bottom",
      page: "home",
      section: "bottomHero",
      data: {
        eyebrow: "Made in small batches",
        headline: "Every Detail",
        image: { url: asset("sofa-1.png"), alt: "Detail of a sofa arm" },
        ctaLabel: "SHOP THE RANGE",
        ctaHref: "/shop",
      },
    },
    {
      id: "pg-craft",
      page: "home",
      section: "craftmanship",
      data: {
        eyebrow: "Our craft",
        slides: [
          { title: "Teak", body: "Kiln-dried and joined by hand.", image: asset("sofa-1.png") },
          { title: "Linen", body: "Woven in small batches.", image: asset("sofa-1.png") },
        ],
        intervalMs: 60000,
        ctaLabel: "ABOUT KHENA",
        ctaHref: "/about",
      },
    },
    {
      id: "pg-sig",
      page: "home",
      section: "signatureCollection",
      data: {
        title: "Signature Edit",
        image: { url: asset("sofa-1.png"), alt: "Signature collection" },
      },
    },
    {
      id: "pg-dfl",
      page: "home",
      section: "designedForLife",
      data: { productIds: [p(0).id, p(1).id, p(2).id] },
    },
  ];
}

export function landingFilled(): Fixture {
  const detail: Fixture = {};
  for (const seed of PRODUCT_SEEDS.slice(0, 3)) {
    detail[`GET /api/products/id/${seed.id}`] = ok({ data: featuredDetail(seed) });
  }
  return { "GET /api/pages": ok(list(homePageRows())), ...detail };
}

export function landingFallback(): Fixture {
  return { "GET /api/pages": ok(list([])) };
}

export function shopFixtures(): Fixture {
  const items = ALL_SUMMARIES;
  const entry = (rows: typeof items, page: number, total: number) =>
    ok(list(rows, { page, limit: 12, total }));
  return {
    // Halaman 1 default (tanpa filter).
    "GET /api/products": entry(items, 1, 30),
    "GET /api/products?limit=12&page=2": entry(items.slice(0, 3), 2, 30),
    "GET /api/products?category=sofa&limit=12&page=1": entry(
      items.filter((i) => i.category.slug === "sofa"),
      1,
      1,
    ),
    "GET /api/products?category=lounge-chair&limit=12&page=1": entry([], 1, 0),
    "GET /api/products?collection=signature&limit=12&page=1": entry(items.slice(0, 4), 1, 4),
    "GET /api/products?limit=12&orderDir=asc&page=1&sort=price": entry([...items].reverse(), 1, 30),
    // Overlay pencarian (limit 6, tanpa page).
    "GET /api/products?limit=6&search=sofa": entry(items.slice(0, 3), 1, 3),
  };
}

/** Jumlah produk per kategori untuk `/categories`: dua per kategori, sama dengan data mock website lama. */
export function categoryCountFixtures(): Fixture {
  const fixture: Fixture = {};
  const counts: { slug: string; productCount: number }[] = [];
  for (const room of ROOMS) {
    for (const category of room.categories) {
      counts.push({ slug: category.slug, productCount: 2 });
      fixture[`GET /api/products?category=${category.slug}&limit=1&page=1`] = ok(
        list(ALL_SUMMARIES.filter((i) => i.category.slug === category.slug).slice(0, 1), {
          page: 1,
          limit: 1,
          total: 2,
        }),
      );
    }
  }
  // Webclient memakai satu endpoint hitung; website lama tetap satu panggilan daftar per kategori.
  fixture["GET /api/categories/product-counts"] = ok(list(counts, { limit: counts.length }));
  return fixture;
}

interface VariantSeed {
  suffix: string;
  color: { name: string; hex: string } | null;
  price: number;
  discountPercent: number;
  stock: number;
  images: string[];
}

/** Detail produk lengkap untuk PDP. `withMedia` mengisi banner lifestyle (media showcase). */
function pdpDetail(sku: string, name: string, variants: VariantSeed[], withMedia: boolean) {
  return {
    id: `pdp-${sku}`,
    slug: sku.toLowerCase(),
    name,
    sku,
    description: "A deep-seated sofa with a solid teak frame and removable linen covers.",
    category: categoryOf("sofa"),
    materialAndCare: {
      materials: "Solid teak, linen blend",
      careInstructions: ["Vacuum weekly", "Spot clean with mild soap"],
    },
    dimensions: {
      product: { width: 200, depth: 90, height: 85, weight: null, image: null },
      box: { width: 210, depth: 100, height: 95, weight: null, image: null },
    },
    media: withMedia ? [asset("sofa-1.png"), asset("sofa-1.png")] : [],
    variants: variants.map((v) => ({
      id: `${sku}-${v.suffix}`,
      sku: `${sku}-${v.suffix}`,
      image: v.images[0] ?? null,
      images: v.images,
      color: v.color
        ? { id: `col-${v.suffix}`, name: v.color.name, hexCode: v.color.hex, swatch: null }
        : null,
      price: v.price,
      discountPercent: v.discountPercent,
      priceAfterDiscount: Math.round((v.price * (100 - v.discountPercent)) / 100),
      stock: v.stock,
    })),
  };
}

const RELATED = ALL_SUMMARIES.slice(1, 4);

function pdpFixture(sku: string, detail: ReturnType<typeof pdpDetail>): Fixture {
  return {
    [`GET /api/products/${sku}`]: ok({ data: detail }),
    [`GET /api/products/${sku}/related`]: ok({ data: RELATED }),
  };
}

/** Varian diskon (stok sedikit) + varian stok habis, dengan foto dan banner lifestyle. */
export function pdpSaleFixtures(): Fixture {
  const photos = [asset("sofa-1.png"), asset("sofa-1.png"), asset("sofa-1.png")];
  return pdpFixture(
    "SOFA-001",
    pdpDetail(
      "SOFA-001",
      "Alpha Sofa",
      [
        {
          suffix: "BLK",
          color: { name: "Black", hex: "#1C1C1C" },
          price: 4500000,
          discountPercent: 10,
          stock: 4,
          images: photos,
        },
        {
          suffix: "WHT",
          color: { name: "White", hex: "#F2F0EB" },
          price: 4500000,
          discountPercent: 0,
          stock: 0,
          images: photos.slice(0, 2),
        },
      ],
      true,
    ),
  );
}

/** Semua varian habis: tombol berubah menjadi waitlist. */
export function pdpSoldOutFixtures(): Fixture {
  return pdpFixture(
    "SOFA-001",
    pdpDetail(
      "SOFA-001",
      "Alpha Sofa",
      [
        {
          suffix: "BLK",
          color: { name: "Black", hex: "#1C1C1C" },
          price: 4500000,
          discountPercent: 0,
          stock: 0,
          images: [asset("sofa-1.png")],
        },
      ],
      false,
    ),
  );
}

/** Produk tanpa gambar sama sekali dan tanpa warna. */
export function pdpNoImageFixtures(): Fixture {
  return pdpFixture(
    "SOFA-001",
    pdpDetail(
      "SOFA-001",
      "Alpha Sofa",
      [{ suffix: "STD", color: null, price: 4500000, discountPercent: 0, stock: 12, images: [] }],
      false,
    ),
  );
}

/** Produk yang tidak ada: backend lama menjawab 400, backend baru 404, keduanya code NOT_FOUND. */
export function pdpNotFoundFixtures(set: "old" | "new"): Fixture {
  const status = set === "old" ? 400 : 404;
  const body = { error: { code: "NOT_FOUND", message: "product not found", details: null } };
  return { "GET /api/products/TIDAK-ADA": { status, body } };
}

/** Wishlist user: dua produk tersimpan (muncul sebagai hati terisi di kartu Related Pieces). */
export function wishlistFixtures(): Fixture {
  const saved = RELATED.slice(0, 2).map((product, index) => ({ id: `wl-${index}`, product }));
  return {
    "GET /api/wishlists?limit=100&page=1": ok(list(saved, { page: 1, limit: 100 })),
  };
}
