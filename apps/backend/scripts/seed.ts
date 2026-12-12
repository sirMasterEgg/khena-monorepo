/**
 *   bun run --cwd apps/backend seed            # data wajib
 *   bun run --cwd apps/backend seed --sample   # + data contoh katalog (instruksi 05)
 * Idempoten: aman dijalankan berkali-kali. Juga diekspor sebagai fungsi `seed()` untuk reset-test-db.ts.
 */
import { ALL_PERMISSION_CODES } from "@khena/shared";
import { eq } from "drizzle-orm";
import type { Repositories } from "../src/application/ports/unit-of-work.port";
import type { ActionContext } from "../src/application/shared/action-context";
import type { Container } from "../src/container";
import { createContainer } from "../src/container";
import { SYSTEM_ACTOR } from "../src/domain/shared/actor";
import { loadConfig } from "../src/infrastructure/config/env";
import { auditInsert } from "../src/infrastructure/db/audit";
import { createDb } from "../src/infrastructure/db/client";
import { DrizzleUnitOfWork } from "../src/infrastructure/db/drizzle-unit-of-work";
import type { DbExecutor } from "../src/infrastructure/db/executor";
import { createRepositories } from "../src/infrastructure/db/repositories";
import { departments, employmentTypes } from "../src/infrastructure/db/schema";
import { InMemoryNotificationHub } from "../src/infrastructure/notification/in-memory-notification-hub";
import { runAction } from "../src/presentation/http/run-action";

const OWNER_ROLE_NAME = "Owner";
const SUPER_ADMIN = { name: "Super Admin", email: "admin@khena.local", password: "password123" };

/** Daftar awal (bahasa Inggris, tampil di storefront); admin mengubahnya di menu Care Instructions. */
const DEFAULT_CARE_INSTRUCTIONS = [
  "Wipe clean with a soft, damp cloth.",
  "Avoid direct sunlight.",
  "Keep away from heat sources and open flames.",
  "Avoid harsh chemicals or bleach.",
] as const;

export async function seed(options: { sample: boolean }): Promise<void> {
  const config = loadConfig();
  const container = await createContainer(config);
  const { db, pool } = createDb(config.databaseUrl);
  const repos = createRepositories(db);
  const uow = new DrizzleUnitOfWork(db, new InMemoryNotificationHub(container.logger));
  const ctx = { actor: SYSTEM_ACTOR, requestId: "seed" };
  const log = (message: string) => process.stdout.write(`seed: ${message}\n`);

  try {
    // 1. Permission dari registry.
    const synced = await runAction(
      container.logger,
      container.useCases.access.syncPermissions,
      undefined,
      ctx,
    );
    log(`permission baru: ${synced.inserted}`);

    // 2. Role Owner (sistem) dengan SEMUA permission. Use case menolak mengubah role sistem, jadi
    // seeder memakai repository langsung. Itu hanya boleh untuk role sistem ini: Owner harus
    // selalu mengikuti registry, termasuk permission yang baru ditambahkan di instruksi lanjutan.
    const permissions = await repos.permissions.findByCodes(ALL_PERMISSION_CODES);
    const owner = await uow.run(async (tx) => {
      const existing = await tx.roles.findByName(OWNER_ROLE_NAME);
      const role =
        existing ??
        (await tx.roles.create(
          { name: OWNER_ROLE_NAME, description: "Akses penuh", isSystem: true },
          SYSTEM_ACTOR,
        ));
      await tx.roles.replacePermissions(
        role.id,
        permissions.map((p) => p.id),
        SYSTEM_ACTOR,
      );
      return role;
    });
    log(`role ${OWNER_ROLE_NAME}: ${permissions.length} permission`);

    // 3. Super Admin. Kalau emailnya sudah ada, JANGAN ubah (termasuk passwordnya).
    if (await repos.administrators.findByEmail(SUPER_ADMIN.email)) {
      log(`administrator ${SUPER_ADMIN.email} sudah ada, dilewati`);
    } else {
      await runAction(
        container.logger,
        container.useCases.access.createAdministrator,
        { ...SUPER_ADMIN, roleId: owner.id },
        ctx,
      );
      log(`administrator ${SUPER_ADMIN.email} dibuat`);
    }

    // 4. Care instruction default (data wajib): form produk butuh minimal satu.
    const care = await runAction(
      container.logger,
      container.useCases.catalog.seedDefaultCareInstructions,
      { instructions: DEFAULT_CARE_INSTRUCTIONS },
      ctx,
    );
    log(`care instruction default: ${care.inserted}`);

    // 5. --sample: data contoh katalog (dipakai e2e instruksi 07/08; jangan ubah nama/SKU/harga
    // tanpa memperbarui e2e). Idempoten berdasarkan slug / nama / base SKU.
    if (options.sample) {
      await seedSampleCatalog(container, repos, db, ctx, log);
      await seedSamplePages(container, repos, ctx, log);
      await seedSamplePromo(container, repos, ctx, log);
      await seedSampleCareers(container, repos, db, ctx, log);
    }
  } finally {
    await container.shutdown();
    await pool.end();
  }
}

type Log = (message: string) => void;

const SAMPLE_ROOM_TYPES = [
  { name: "Living Room", slug: "living-room", sortOrder: 1 },
  { name: "Dining Room", slug: "dining-room", sortOrder: 2 },
  { name: "Bedroom", slug: "bedroom", sortOrder: 3 },
] as const;

const SAMPLE_CATEGORIES = [
  { name: "Sofa", slug: "sofa", status: "published", sortOrder: 1, roomType: "living-room" },
  { name: "Meja", slug: "meja", status: "published", sortOrder: 2, roomType: "dining-room" },
  { name: "Kursi", slug: "kursi", status: "published", sortOrder: 3, roomType: "dining-room" },
  { name: "Lemari", slug: "lemari", status: "draft", sortOrder: 4, roomType: "bedroom" },
] as const;

const SAMPLE_FINISHES = ["Wood", "Fabric"] as const;

const SAMPLE_COLORS = [
  { name: "Hitam", hexCode: "#000000", finish: "Fabric" },
  { name: "Putih", hexCode: "#FFFFFF", finish: "Fabric" },
  { name: "Natural Oak", hexCode: "#C8A165", finish: "Wood" },
] as const;

/** Collection contoh: berisi varian (SKU) yang sudah ada di SAMPLE_PRODUCTS. */
const SAMPLE_COLLECTION = {
  name: "Signature",
  slug: "signature",
  status: "published",
  skus: ["SOFA-001-BLK", "MEJA-001-OAK"],
} as const;

/** Harga modal contoh: 60% dari harga jual. */
const capitalPriceOf = (price: number) => Math.round(price * 0.6);

const SAMPLE_PRODUCTS = [
  {
    name: "Sofa Alpha",
    baseSku: "SOFA-001",
    category: "sofa",
    status: "published",
    weightGrams: 40_000,
    description: "Sofa tiga dudukan dengan rangka kayu solid dan bantalan busa padat.",
    variants: [
      {
        sku: "SOFA-001-BLK",
        color: "Hitam",
        price: 4_500_000,
        // Diskon 10% dari harga coret Rp 5.000.000 → harga bayar Rp 4.500.000 (nilai e2e 07/08).
        discountPercent: 10,
        visibility: "visible",
        initialStock: 7,
      },
      {
        sku: "SOFA-001-WHT",
        color: "Putih",
        price: 4_500_000,
        visibility: "visible",
        initialStock: 0,
      },
    ],
  },
  {
    name: "Meja Beta",
    baseSku: "MEJA-001",
    category: "meja",
    status: "published",
    weightGrams: 25_000,
    description: "Meja makan kayu jati finishing natural untuk empat orang.",
    variants: [
      {
        sku: "MEJA-001-OAK",
        color: "Natural Oak",
        price: 2_250_000,
        visibility: "visible",
        initialStock: 3,
      },
    ],
  },
  {
    name: "Kursi Gamma",
    baseSku: "KURSI-001",
    category: "kursi",
    status: "published",
    weightGrams: 6_000,
    description: "Kursi makan ringan dengan sandaran ergonomis.",
    variants: [
      {
        sku: "KURSI-001-BLK",
        color: "Hitam",
        price: 750_000,
        visibility: "visible",
        initialStock: 20,
      },
      {
        sku: "KURSI-001-OAK",
        color: "Natural Oak",
        price: 750_000,
        visibility: "hidden",
        initialStock: 5,
      },
    ],
  },
  {
    name: "Lemari Delta",
    baseSku: "LEMARI-001",
    category: "lemari",
    status: "draft",
    weightGrams: 60_000,
    description: "Lemari pakaian dua pintu (draft, belum tayang).",
    variants: [
      {
        sku: "LEMARI-001-STD",
        color: "Natural Oak",
        price: 3_500_000,
        visibility: "visible",
        initialStock: 2,
      },
    ],
  },
] as const;

const EMPTY_QNA = { items: [] };

/** Teks home disalin dari LANDING_FALLBACK website lama; tanpa gambar (url kosong). */
const SAMPLE_PAGES: { page: string; section: string; data: unknown }[] = [
  {
    page: "home",
    section: "mainHero",
    data: {
      eyebrow: "Spring / Summer 2026",
      headline: "Timeless Living",
      image: { url: "", alt: "Sofa and oak table in a sunlit living room" },
      ctaLabel: "Discover Collection",
      ctaHref: "/collections",
    },
  },
  {
    page: "home",
    section: "craftmanship",
    data: {
      eyebrow: "Craftsmanship",
      slides: [
        {
          title: "Our Materials",
          body: "Every piece begins with material chosen for how it ages, not just how it looks on day one.",
          image: "",
        },
        {
          title: "Solid Timber",
          body: "Kiln-dried teak and oak, joined with traditional techniques built to outlast trends.",
          image: "",
        },
        {
          title: "Hand-Loomed Textile",
          body: "Woven by artisan partners using natural fibres, dyed in small, considered batches.",
          image: "",
        },
        {
          title: "Natural Stone",
          body: "Quarried stone surfaces, each with its own grain — no two pieces are ever identical.",
          image: "",
        },
      ],
      intervalMs: 1000,
      ctaLabel: "DISCOVER THE MATERIALS",
      ctaHref: "/about",
    },
  },
  {
    page: "home",
    section: "signatureCollection",
    data: { title: "Signature Collection", image: { url: "", alt: "Signature Collection" } },
  },
  {
    page: "home",
    section: "bottomHero",
    data: {
      eyebrow: "Premium Panels · Refined Finishes · Wood Accents",
      headline: "Every Piece",
      image: { url: "", alt: "Wood accent panels in a finished room" },
      ctaLabel: "EXPLORE THE RANGE",
      ctaHref: "/shop",
    },
  },
  { page: "home", section: "designedForLife", data: { productIds: [] } },
  { page: "faq", section: "items", data: EMPTY_QNA },
  { page: "care", section: "items", data: EMPTY_QNA },
  { page: "shipping", section: "items", data: EMPTY_QNA },
  { page: "returns", section: "items", data: EMPTY_QNA },
  { page: "assembly", section: "manuals", data: { manuals: [] } },
  { page: "contract", section: "projects", data: { projects: [] } },
];

/** Isi CMS halaman contoh (instruksi 16): semua section `published`, tanpa gambar. Idempoten. */
async function seedSamplePages(
  container: Container,
  repos: Repositories,
  ctx: ActionContext,
  log: Log,
): Promise<void> {
  let created = 0;
  for (const sample of SAMPLE_PAGES) {
    if (await repos.pages.findByPageSection(sample.page, sample.section)) continue;
    await runAction(
      container.logger,
      container.useCases.cms.createPage,
      {
        page: sample.page,
        section: sample.section,
        status: "published",
        data: JSON.stringify(sample.data),
        files: [],
      },
      ctx,
    );
    created += 1;
  }
  log(`contoh halaman CMS: ${created} section baru dari ${SAMPLE_PAGES.length}`);
}

/** Kode promo contoh untuk e2e checkout (PROMO10 = 10% untuk semua produk). Jangan ubah tanpa memperbarui e2e. */
async function seedSamplePromo(
  container: Container,
  repos: Repositories,
  ctx: ActionContext,
  log: Log,
): Promise<void> {
  if (await repos.discounts.findByCode("PROMO10")) {
    log("promo PROMO10 sudah ada, dilewati");
    return;
  }
  await runAction(
    container.logger,
    container.useCases.discount.createDiscount,
    {
      code: "PROMO10",
      discountType: "percentage",
      discountValue: 10,
      appliesToType: "all_products",
      startDate: "2020-01-01T00:00:00.000Z",
      endDate: "2099-12-31T00:00:00.000Z",
      status: "active",
    },
    ctx,
  );
  log("promo PROMO10 dibuat");
}

/**
 * Satu lowongan terbuka untuk e2e karier webclient. Departemen dan jenis pekerjaan belum punya
 * endpoint tulis (daftar tetap), jadi dimasukkan langsung. Jangan ubah judul tanpa memperbarui e2e.
 */
async function seedSampleCareers(
  container: Container,
  repos: Repositories,
  db: DbExecutor,
  ctx: ActionContext,
  log: Log,
): Promise<void> {
  const departmentId = await ensureNamed(db, departments, "Design");
  const employmentTypeId = await ensureNamed(db, employmentTypes, "Full-time");
  const title = "Sample Furniture Designer";
  if (await repos.jobs.slugExists("sample-furniture-designer")) {
    log("lowongan contoh sudah ada, dilewati");
    return;
  }
  await runAction(
    container.logger,
    container.useCases.career.createJob,
    {
      jobTitle: title,
      departmentId,
      employmentTypeId,
      location: "Jakarta",
      status: "open",
      roleDescription: "Design pieces that last.",
      requirements: "Three years of furniture design experience.",
      benefits: "Health cover.",
    },
    ctx,
  );
  log("lowongan contoh dibuat");
}

async function ensureNamed(
  db: DbExecutor,
  table: typeof departments | typeof employmentTypes,
  name: string,
): Promise<string> {
  const [existing] = await db.select({ id: table.id }).from(table).where(eq(table.name, name));
  if (existing) return existing.id;
  const id = Bun.randomUUIDv7();
  await db.insert(table).values({ id, name, ...auditInsert(SYSTEM_ACTOR) });
  return id;
}

async function seedSampleCatalog(
  container: Container,
  repos: Repositories,
  db: DbExecutor,
  ctx: ActionContext,
  log: Log,
): Promise<void> {
  const uc = container.useCases.catalog;
  const run = <I, O>(useCase: Parameters<typeof runAction<I, O>>[1], input: I) =>
    runAction(container.logger, useCase, input, ctx);

  const roomTypeIds = new Map<string, string>();
  for (const roomType of SAMPLE_ROOM_TYPES) {
    const existing = await repos.roomTypes.findBySlug(roomType.slug);
    roomTypeIds.set(roomType.slug, existing?.id ?? (await run(uc.createRoomType, roomType)).id);
  }

  const categoryIds = new Map<string, string>();
  for (const { roomType, ...category } of SAMPLE_CATEGORIES) {
    const existing = await repos.categories.findBySlug(category.slug);
    const id =
      existing?.id ??
      (await run(uc.createCategory, { ...category, roomTypeId: roomTypeIds.get(roomType) ?? "" }))
        .id;
    categoryIds.set(category.slug, id);
  }

  const finishIds = new Map<string, string>();
  for (const name of SAMPLE_FINISHES) {
    const existing = await repos.finishes.findByName(name);
    finishIds.set(name, existing?.id ?? (await run(uc.createFinish, { name })).id);
  }

  const colorIds = new Map<string, string>();
  for (const { finish, ...color } of SAMPLE_COLORS) {
    const finishId = finishIds.get(finish) ?? null;
    const existing = await repos.colors.findByName(color.name);
    if (existing) {
      // Warna lama (sebelum instruksi 11) dikaitkan ke finish tanpa mengubah nama/hex.
      if ((existing.finish?.id ?? null) !== finishId) {
        await run(uc.updateColor, { id: existing.id, finishId });
      }
      colorIds.set(color.name, existing.id);
    } else {
      colorIds.set(color.name, (await run(uc.createColor, { ...color, finishId })).id);
    }
  }

  // Produk contoh memakai daftar default (sudah diisi di atas); yang belum ada ditambahkan.
  const existingCare = new Map(
    (await repos.careInstructions.listAll()).map((c) => [c.instruction.toLowerCase(), c.id]),
  );
  const careIds: string[] = [];
  for (const instruction of DEFAULT_CARE_INSTRUCTIONS) {
    const existing = existingCare.get(instruction.toLowerCase());
    careIds.push(existing ?? (await run(uc.createCareInstruction, { instruction })).id);
  }

  let created = 0;
  for (const product of SAMPLE_PRODUCTS) {
    if (await repos.products.findByBaseSku(product.baseSku)) continue;
    await run(uc.createProduct, {
      categoryId: categoryIds.get(product.category) ?? "",
      name: product.name,
      baseSku: product.baseSku,
      description: product.description,
      status: product.status,
      weightGrams: product.weightGrams,
      careInstructionIds: careIds,
      variants: product.variants.map((variant) => ({
        sku: variant.sku,
        colorId: colorIds.get(variant.color) ?? null,
        price: variant.price,
        discountPercent: "discountPercent" in variant ? variant.discountPercent : undefined,
        capitalPrice: capitalPriceOf(variant.price),
        visibility: variant.visibility,
        initialStock: variant.initialStock,
      })),
    });
    created += 1;
  }

  if (!(await repos.collections.findBySlug(SAMPLE_COLLECTION.slug))) {
    const found = await repos.variants.findBySkus([...SAMPLE_COLLECTION.skus]);
    const variantIds = SAMPLE_COLLECTION.skus.flatMap((sku) => {
      const variant = found.find((v) => v.sku === sku);
      return variant ? [variant.id] : [];
    });
    await run(container.useCases.collection.createCollection, {
      name: SAMPLE_COLLECTION.name,
      slug: SAMPLE_COLLECTION.slug,
      status: SAMPLE_COLLECTION.status,
      variantIds,
    });
  }
  log(
    `contoh katalog: ${SAMPLE_CATEGORIES.length} kategori, ${SAMPLE_COLORS.length} warna, ${SAMPLE_FINISHES.length} finish, ${DEFAULT_CARE_INSTRUCTIONS.length} care instruction, 1 collection, ${created} produk baru`,
  );
}

if (import.meta.main) {
  try {
    await seed({ sample: process.argv.includes("--sample") });
  } catch (error) {
    console.error("seed gagal:", error);
    process.exit(1);
  }
}
