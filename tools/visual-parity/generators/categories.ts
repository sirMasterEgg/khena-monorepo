import { api, both, data, type FixtureSet, ISO, list, ok } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };

export const ROOM_TYPES = [
  { id: "rt-1", name: "Living Room", slug: "living-room" },
  { id: "rt-2", name: "Bedroom", slug: "bedroom" },
];

export const CATEGORIES = [
  { id: "cat-1", name: "Sofas", roomType: 0, sortOrder: 1, status: "published" },
  { id: "cat-2", name: "Coffee Tables", roomType: 0, sortOrder: 2, status: "published" },
  { id: "cat-3", name: "Storage", roomType: 0, sortOrder: 3, status: "draft" },
  { id: "cat-4", name: "Beds", roomType: 1, sortOrder: 1, status: "published" },
  { id: "cat-5", name: "Wardrobes", roomType: 1, sortOrder: 2, status: "draft" },
] as const;

export type Category = (typeof CATEGORIES)[number];

function roomTypeItem(set: FixtureSet, rt: (typeof ROOM_TYPES)[number], index: number) {
  return set === "old"
    ? { id: rt.id, roomType: rt.name, createdAt: ISO.a, updatedAt: ISO.a }
    : {
        id: rt.id,
        name: rt.name,
        slug: rt.slug,
        sortOrder: index,
        categoryCount: CATEGORIES.filter((c) => c.roomType === index).length,
        createdAt: ISO.a,
        updatedAt: ISO.a,
        ...AUDIT,
      };
}

export function categoryItem(set: FixtureSet, c: Category) {
  const rt = ROOM_TYPES[c.roomType];
  if (!rt) throw new Error("room type tidak ada");
  return set === "old"
    ? {
        id: c.id,
        category: c.name,
        order: c.sortOrder,
        roomTypeId: rt.id,
        status: c.status,
        createdAt: ISO.a,
        updatedAt: ISO.a,
      }
    : {
        id: c.id,
        name: c.name,
        slug: c.name.toLowerCase().replace(/\s+/g, "-"),
        status: c.status,
        sortOrder: c.sortOrder,
        productCount: 3,
        roomType: { id: rt.id, name: rt.name },
        createdAt: ISO.a,
        updatedAt: ISO.a,
        ...AUDIT,
      };
}

/** Detail lama: `roomTypeId` diganti objek `roomType` ter-expand. */
function categoryDetail(set: FixtureSet, c: Category) {
  const rt = ROOM_TYPES[c.roomType];
  if (!rt) throw new Error("room type tidak ada");
  if (set === "new") return categoryItem(set, c);
  const { roomTypeId: _drop, ...rest } = categoryItem(set, c) as ReturnType<typeof categoryItem> & {
    roomTypeId: string;
  };
  return { ...rest, roomType: { id: rt.id, roomType: rt.name } };
}

function stats(items: readonly Category[]) {
  return {
    totalCategories: items.length,
    publishedCategories: items.filter((c) => c.status === "published").length,
    draftCategories: items.filter((c) => c.status === "draft").length,
    roomGroups: new Set(items.map((c) => c.roomType)).size,
  };
}

function scenarioFor(set: FixtureSet, items: readonly Category[]) {
  const p = api(set);
  return {
    [`GET ${p}/categories`]: ok(
      list(
        items.map((c) => categoryItem(set, c)),
        { limit: 10 },
      ),
    ),
    [`GET ${p}/categories/stats`]: ok(data(stats(items))),
    [`GET ${p}/room-types`]: ok(
      list(
        ROOM_TYPES.map((rt, i) => roomTypeItem(set, rt, i)),
        { limit: 100 },
      ),
    ),
    [`GET ${p}/categories/:id`]: ok(data(categoryDetail(set, CATEGORIES[0]))),
  };
}

export function generateCategories(): void {
  both("categories-list", (set) => scenarioFor(set, CATEGORIES));
  both("categories-empty", (set) => scenarioFor(set, []));
  both("categories-published", (set) =>
    scenarioFor(
      set,
      CATEGORIES.filter((c) => c.status === "published"),
    ),
  );
  both("category-editor", (set) => scenarioFor(set, CATEGORIES));
}
