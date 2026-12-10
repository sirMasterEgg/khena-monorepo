import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";
import { MEDIA_FILES, newFile, oldFile } from "./media";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

interface CollectionSpec {
  id: string;
  name: string;
  slug: string;
  status: "published" | "draft";
  totalProducts: number;
}

const COLLECTIONS: CollectionSpec[] = [
  {
    id: "col-a",
    name: "Modern Living",
    slug: "modern-living",
    status: "published",
    totalProducts: 4,
  },
  {
    id: "col-b",
    name: "Scandinavian Calm",
    slug: "scandinavian-calm",
    status: "published",
    totalProducts: 6,
  },
  {
    id: "col-c",
    name: "Outdoor Terrace",
    slug: "outdoor-terrace",
    status: "draft",
    totalProducts: 0,
  },
  { id: "col-d", name: "Small Spaces", slug: "small-spaces", status: "draft", totalProducts: 3 },
  { id: "col-e", name: "Winter Edit", slug: "winter-edit", status: "published", totalProducts: 2 },
];

/** Empat item pada detail koleksi (varian dari produk berbeda, urut). */
const ITEMS = [
  { id: "var-1", name: "Aurora Sofa", sku: "SOFA001-SAND" },
  { id: "var-2", name: "Nordic Coffee Table", sku: "TABLE001-OAK" },
  { id: "var-3", name: "Luna Bed Frame", sku: "BED001-IVORY" },
  { id: "var-4", name: "Cloud Sofa", sku: "SOFA002-GREY" },
];

const cover = MEDIA_FILES[0];
const banner = MEDIA_FILES[1];
if (!cover || !banner) throw new Error("media fixture kurang");

function listItem(set: FixtureSet, c: CollectionSpec) {
  if (set === "old") {
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      coverImage: oldFile(cover),
      bannerImage: oldFile(banner),
      status: c.status,
      totalProducts: c.totalProducts,
      createdAt: ISO.a,
      updatedAt: ISO.a,
    };
  }
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: null,
    coverImage: newFile(cover),
    bannerImage: newFile(banner),
    status: c.status,
    totalProducts: c.totalProducts,
    createdAt: ISO.a,
    updatedAt: ISO.a,
    ...AUDIT,
  };
}

function detail(set: FixtureSet) {
  const c = COLLECTIONS[0];
  if (!c) throw new Error("collection kosong");
  const base = listItem(set, { ...c, totalProducts: ITEMS.length });
  if (set === "old") {
    return {
      ...base,
      products: ITEMS.map((it, i) => ({ id: it.id, name: it.name, sku: it.sku, order: i })),
    };
  }
  return {
    ...base,
    items: ITEMS.map((it, i) => ({
      variantId: it.id,
      sku: it.sku,
      productName: it.name,
      sortOrder: i,
    })),
  };
}

const stats = (items: CollectionSpec[]) => ({
  totalCollections: items.length,
  published: items.filter((c) => c.status === "published").length,
  draft: items.filter((c) => c.status === "draft").length,
  totalProductsInCollections: items.reduce((sum, c) => sum + c.totalProducts, 0),
});

function listScenario(set: FixtureSet, items: CollectionSpec[]) {
  const p = api(set);
  return {
    [`GET ${p}/collections`]: ok(
      list(
        items.map((c) => listItem(set, c)),
        { limit: 10 },
      ),
    ),
    [`GET ${p}/collections/stats`]: ok(data(stats(items))),
  };
}

export function generateCollections(): void {
  both("collections-list", (set) => listScenario(set, COLLECTIONS));
  both("collections-empty", (set) => listScenario(set, []));
  const withDetail = (set: FixtureSet) => ({
    ...listScenario(set, COLLECTIONS),
    [`GET ${api(set)}/collections/:id`]: ok(data(detail(set))),
  });
  both("collection-detail", withDetail);
  both("collection-editor", withDetail);
}
