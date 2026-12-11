import { api, asset, both, data, type FixtureSet, ISO, ok, writeScenario } from "./lib";

const AUDIT = { createdBy: "admin:adm-1", updatedBy: "admin:adm-1" };
const IMG = asset("sofa-1.png");

function row(
  set: FixtureSet,
  id: string,
  page: string,
  section: string,
  status: "draft" | "published",
  content: unknown,
) {
  const base = { id, page, section, status, data: content, createdAt: ISO.a, updatedAt: ISO.b };
  return set === "old"
    ? { ...base, deletedAt: null, createdBy: null, updatedBy: null, deletedBy: null }
    : { ...base, ...AUDIT };
}

/** Gambar hero: lama menyimpan `{url, alt}`, baru menyimpan string URL. */
const heroImage = (set: FixtureSet) => (set === "old" ? { url: IMG, alt: "" } : IMG);

function landingRows(set: FixtureSet) {
  const hero = (eyebrow: string, headline: string) => ({
    eyebrow,
    headline,
    image: heroImage(set),
    ctaLabel: "Shop now",
    ctaHref: "/collections",
  });
  return [
    row(
      set,
      "pg-1",
      "home",
      "mainHero",
      "published",
      hero("New season", "Furniture made to live with"),
    ),
    row(
      set,
      "pg-2",
      "home",
      "bottomHero",
      "draft",
      hero("Visit us", "Find your next favourite piece"),
    ),
    row(set, "pg-3", "home", "craftmanship", "published", {
      eyebrow: "Our craft",
      ctaLabel: "Learn more",
      ctaHref: "/about",
      intervalMs: 5000,
      slides: [
        { title: "Solid wood", body: "Sourced from certified forests.", image: IMG },
        { title: "Hand finished", body: "Every piece is sanded by hand.", image: IMG },
      ],
    }),
    row(set, "pg-4", "home", "signatureCollection", "published", {
      title: "The Signature Collection",
      image: { url: IMG, alt: "Signature sofa" },
    }),
    row(set, "pg-5", "home", "designedForLife", "published", { productIds: [] }),
  ];
}

function qnaRows(set: FixtureSet) {
  const items = (n: string) => ({
    items: [
      {
        id: `${n}-1`,
        question: "How long does delivery take?",
        answer: "Usually 3 to 5 working days.",
        category: "Delivery",
        updatedAt: "2026-11-20",
      },
      {
        id: `${n}-2`,
        question: "Can I change my order?",
        answer: "Yes, before it is packed.",
        category: "",
        updatedAt: "2026-11-21",
      },
    ],
  });
  return [
    row(set, "pg-6", "faq", "items", "published", items("faq")),
    row(set, "pg-7", "returns", "items", "published", items("ret")),
  ];
}

function otherRows(set: FixtureSet) {
  return [
    row(set, "pg-8", "assembly", "manuals", "published", {
      manuals: [
        {
          id: "man-1",
          fileUrl: "http://localhost:9000/assets/manual.pdf",
          fileName: "sofa-assembly.pdf",
          fileSize: "700 KB",
          productSku: "SOFA-001-GRY",
          productName: "Sofa Minimalis",
          updatedAt: "2026-11-22",
        },
      ],
    }),
    row(set, "pg-9", "contract", "projects", "published", {
      projects: [
        {
          id: "prj-1",
          field: "Hotel Lobby",
          description: "Custom seating for a 120 room hotel.",
          status: "published",
          updatedAt: "2026-11-23",
        },
      ],
    }),
  ];
}

/** Katalog PDF (K34). */
const catalogueRow = () =>
  row("new", "pg-10", "catalogue", "file", "published", {
    edition: "2026 Edition",
    fileUrl: asset("khena-catalogue.pdf"),
    fileName: "khena-catalogue.pdf",
    sizeBytes: 13_002_342,
    pageCount: 84,
    updatedAt: ISO.c,
  });

function scenario(set: FixtureSet, kind: "full" | "empty", extra: unknown[] = []) {
  const p = api(set);
  const rows =
    kind === "full" ? [...landingRows(set), ...qnaRows(set), ...otherRows(set), ...extra] : [];
  return {
    [`GET ${p}/pages`]: ok(data(rows)),
    [`GET ${p}/products`]: ok({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }),
  };
}

export function generatePages(): void {
  both("pages-full", (set) => scenario(set, "full"));
  both("pages-empty", (set) => scenario(set, "empty"));
  // Tab Catalogue tidak ada di backpanel lama: skenarionya hanya untuk set "new" (spec regresi).
  writeScenario("new", "pages-catalogue-empty", scenario("new", "full"));
  writeScenario("new", "pages-catalogue-full", scenario("new", "full", [catalogueRow()]));
}
