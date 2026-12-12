/** Fixture halaman info webclient: konten CMS, lowongan, dan respons form publik. */
import { created, type Fixture, list, ok } from "./lib";

const QA_FAQ = [
  {
    id: "q1",
    question: "How long does delivery take?",
    answer: "Most pieces arrive within six to eight weeks of confirming your order.",
    category: "Delivery",
    updatedAt: "2026-10-01",
  },
  {
    id: "q2",
    question: "Can I change my order after paying?",
    answer: "Changes are possible until production starts. Contact us as soon as you can.",
    category: "Orders",
    updatedAt: "2026-10-02",
  },
  {
    id: "q3",
    question: "Do you ship outside Indonesia?",
    answer: "Not yet. We currently deliver within Indonesia only.",
    category: "Delivery",
    updatedAt: "2026-10-03",
  },
];

const QA_CARE = [
  {
    id: "c1",
    question: "Solid wood",
    answer: "Dust with a soft dry cloth and avoid direct sunlight.",
    category: "Materials",
    updatedAt: "2026-10-01",
  },
  {
    id: "c2",
    question: "Upholstery",
    answer: "Vacuum weekly and blot spills immediately.",
    category: "Materials",
    updatedAt: "2026-10-02",
  },
];

const QA_SHIPPING = [
  {
    id: "s1",
    question: "Dispatch",
    answer: "Pieces are dispatched after quality inspection.",
    category: "",
    updatedAt: "2026-10-01",
  },
  {
    id: "s2",
    question: "White-glove delivery",
    answer: "Our crew carries the piece into your room and removes the packaging.",
    category: "",
    updatedAt: "2026-10-02",
  },
];

const QA_RETURNS = [
  {
    id: "r1",
    question: "Made-to-order pieces",
    answer: "Made-to-order pieces can only be returned if they arrive damaged.",
    category: "",
    updatedAt: "2026-10-01",
  },
];

const MANUALS = [
  {
    id: "m1",
    fileUrl: "http://localhost:9000/assets/manual-alpha.pdf",
    fileName: "alpha-sofa-assembly.pdf",
    fileSize: "700 KB",
    productSku: "SOFA-001",
    productName: "Alpha Sofa",
    updatedAt: "2026-10-05",
  },
  {
    id: "m2",
    fileUrl: "http://localhost:9000/assets/manual-gamma.pdf",
    fileName: "gamma-chair-assembly.pdf",
    fileSize: "1.2 MB",
    productSku: "",
    productName: "",
    updatedAt: "2026-10-06",
  },
];

const PROJECTS = [
  {
    id: "p1",
    field: "Hospitality",
    description: "Lobby and suite furnishing for a boutique hotel in Ubud.",
    status: "published",
    updatedAt: "2026-10-01",
  },
  {
    id: "p2",
    field: "Draft only",
    description: "This project must never show.",
    status: "draft",
    updatedAt: "2026-10-02",
  },
];

const CAREERS = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "furniture-designer",
    positionTitle: "Furniture Designer",
    department: { id: "d1", name: "Design" },
    employmentType: { id: "e1", name: "Full-time" },
    location: "Jakarta",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    slug: "showroom-consultant",
    positionTitle: "Showroom Consultant",
    department: { id: "d2", name: "Sales" },
    employmentType: { id: "e2", name: "Contract" },
    location: "Bandung",
  },
];

const row = (page: string, section: string, data: unknown) => ({
  id: `${page}-${section}`,
  page,
  section,
  data,
});

/** Nilai sama dengan teks tetap website lama, supaya halaman katalog tetap bisa dibanding. */
const CATALOGUE = {
  edition: "2026 Edition",
  fileUrl: "http://localhost:9000/assets/khena-catalogue.pdf",
  fileName: "khena-catalogue.pdf",
  sizeBytes: 13_002_342,
  pageCount: 84,
  updatedAt: "2026-10-01T00:00:00.000Z",
};

function pagesFixture(
  items: Record<string, unknown[]>,
  manuals: unknown[],
  projects: unknown[],
  catalogue?: typeof CATALOGUE & { thumbnailUrl?: string },
) {
  const qa = (page: string) => ok(list([row(page, "items", { items: items[page] ?? [] })]));
  return {
    "GET /api/pages?page=faq&section=items": qa("faq"),
    "GET /api/pages?page=care&section=items": qa("care"),
    "GET /api/pages?page=shipping&section=items": qa("shipping"),
    "GET /api/pages?page=returns&section=items": qa("returns"),
    "GET /api/pages?page=assembly&section=manuals": ok(
      list([row("assembly", "manuals", { manuals })]),
    ),
    "GET /api/pages?page=contract&section=projects": ok(
      list([row("contract", "projects", { projects })]),
    ),
    "GET /api/pages?page=catalogue&section=file": ok(
      list(catalogue ? [row("catalogue", "file", catalogue)] : []),
    ),
  } satisfies Fixture;
}

const MESSAGE = (message: string) => ({ data: { message } });

/** Katalog dengan sampul (K58): tidak ada di website lama, hanya untuk spec regresi. */
export function infoCoverFixtures(): Fixture {
  return pagesFixture({}, [], [], {
    ...CATALOGUE,
    thumbnailUrl: "http://localhost:9000/assets/sofa-1.png",
  });
}

/** Konten terisi, lowongan, dan semua form menerima kiriman. */
export function infoContentFixtures(): Fixture {
  const detail: Fixture = {};
  for (const career of CAREERS) {
    detail[`GET /api/careers/${career.slug}`] = ok({
      data: {
        ...career,
        roleDescription: `Shape the next Khena collection as ${career.positionTitle}.\nWork closely with our workshop.`,
        requirements: "Three years of experience.\nA portfolio of finished work.",
        benefits:
          career.slug === "furniture-designer" ? "Health cover and a materials allowance." : null,
      },
    });
  }
  return {
    ...pagesFixture(
      { faq: QA_FAQ, care: QA_CARE, shipping: QA_SHIPPING, returns: QA_RETURNS },
      MANUALS,
      PROJECTS,
      CATALOGUE,
    ),
    "GET /api/careers?limit=48&page=1": ok(list(CAREERS, { limit: 48 })),
    ...detail,
    "POST /api/careers/apply": created(MESSAGE("application sent successfully")),
    "POST /api/inquiries": created(MESSAGE("inquiry sent successfully")),
    "POST /api/leads": created(MESSAGE("request sent successfully")),
  };
}

/** Semua daftar kosong: empty state tiap halaman. */
export function infoEmptyFixtures(): Fixture {
  return {
    ...pagesFixture({}, [], []),
    "GET /api/careers?limit=48&page=1": ok(list([], { limit: 48 })),
  };
}

/** Lowongan gagal dimuat dan pengiriman lamaran ditolak backend. */
export function infoCareerFailedFixtures(): Fixture {
  return {
    "GET /api/careers?limit=48&page=1": {
      status: 500,
      body: { error: { code: "INTERNAL_ERROR", message: "internal server error", details: null } },
    },
  };
}

export function infoCareerRejectedFixtures(): Fixture {
  const base = infoContentFixtures();
  return {
    ...base,
    "POST /api/careers/apply": {
      status: 400,
      body: { error: { code: "BAD_REQUEST", message: "job not found", details: null } },
    },
  };
}
