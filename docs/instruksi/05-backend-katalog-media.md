# 05 — Backend: Katalog, Stok & Media

> Kerjakan **berurutan per tahap**. Setiap tahap punya "Selesai jika": jangan lanjut sebelum
> kriteria itu terpenuhi, lalu commit. Kalau ada yang tidak sesuai, **berhenti dan tanyakan**.

## Hubungan dengan Instruksi Sebelumnya

- **04 harus sudah selesai**: `requirePermission` (termasuk CSRF otomatis), actor `admin:<id>`, seeder,
  dan `AuditDto` di `@khena/shared` sudah ada.
- Pola modul: [03 §6](03-backend-fondasi.md#6-pola-modul-wajib-ditiru-instruksi-0406). Tahap 2 dokumen
  ini menulis **modul Kategori secara lengkap** sebagai contoh. Modul lain (warna, produk, varian, stok,
  gambar) **meniru** contoh itu dan hanya dijelaskan lewat tabel.
- Referensi bisnis lama: `../khena-backend/docs/04-database.md` (Katalog), `07-alur-bisnis.md` (Stok
  sebagai Ledger), `08-media-dan-konten.md`, `06-api-publik.md` (Katalog).
- Keputusan owner: K9 (kategori + warna + produk + varian + stok + gambar), K11 (S3-compatible, `file-type`).

## 0. Ringkasan

```mermaid
erDiagram
  categories ||--o{ products : memiliki
  products ||--|{ product_variants : varian
  colors |o--o{ product_variants : warna
  products ||--o{ product_images : galeri
  product_variants |o--o{ product_images : "gambar varian (opsional)"
  product_variants ||--o{ stock_movements : ledger
```

Perbedaan dengan katalog lama (disengaja, MVP):

| Lama | Monorepo |
|---|---|
| room type → kategori → produk | kategori → produk (room type ke 09) |
| finish → warna | warna saja (finish ke 09) |
| `detail_products.price` = harga setelah diskon + `discountPercent` | `product_variants.price` = harga yang dibayar + `compare_at_price` (harga coret, opsional) |
| Berat kg integer | `weight_grams` integer (Biteship memakai gram) |
| Media library dengan folder + multipart 500 MB | Upload gambar langsung ke produk, maks 5 MB/file |
| Identitas produk di storefront = base SKU | = `slug` |
| collection, care instruction | 09 |

Yang **sama**: stok adalah ledger (`SUM(quantity)`), SKU varian unik, tipe file dari isi file,
upload lewat server (tanpa presigned URL), nama objek memakai UUID v7.

---

## 1. Tahap 1 — DTO, ENV storage, port storage

### 1.1 `packages/shared/src/dto/catalog.ts`

```ts
import type { CategoryStatus, ProductStatus, StockMovementReason, VariantVisibility } from "../enums";
import type { AuditDto } from "./access";

// ---------- Admin ----------

export interface CategoryDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
  productCount: number;
}

export interface ColorDto extends AuditDto {
  id: string;
  name: string;
  hexCode: string; // "#RRGGBB"
}

export interface ProductImageDto {
  id: string;
  url: string;
  altText: string | null;
  variantId: string | null;
  sortOrder: number;
}

export interface AdminVariantDto extends AuditDto {
  id: string;
  sku: string;
  color: { id: string; name: string; hexCode: string } | null;
  price: number;
  compareAtPrice: number | null;
  visibility: VariantVisibility;
  sortOrder: number;
  stock: number;
}

export interface AdminProductListItemDto {
  id: string;
  name: string;
  slug: string;
  baseSku: string;
  status: ProductStatus;
  category: { id: string; name: string };
  variantCount: number;
  totalStock: number;
  minPrice: number | null;
  maxPrice: number | null;
  thumbnailUrl: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminProductDetailDto extends AuditDto {
  id: string;
  name: string;
  slug: string;
  baseSku: string;
  description: string;
  materials: string | null;
  status: ProductStatus;
  category: { id: string; name: string };
  weightGrams: number;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  minStockAlert: number;
  variants: AdminVariantDto[];
  images: ProductImageDto[];
}

export interface StockMovementDto {
  id: string;
  variantId: string;
  quantity: number;
  reason: StockMovementReason;
  referenceId: string | null;
  note: string | null;
  balanceAfter: number;
  createdAt: string;
  createdBy: string;
}

// ---------- Publik (storefront) ----------

export interface PublicCategoryDto {
  id: string;
  name: string;
  slug: string;
}

export interface PublicImageDto {
  url: string;
  altText: string | null;
}

export interface PublicProductSummaryDto {
  id: string;
  slug: string;
  name: string;
  category: PublicCategoryDto;
  image: PublicImageDto | null;
  /** Harga varian visible termurah. */
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
}

export interface PublicVariantDto {
  id: string;
  sku: string;
  color: { name: string; hexCode: string } | null;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  images: PublicImageDto[];
}

export interface PublicProductDetailDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  materials: string | null;
  category: PublicCategoryDto;
  dimensions: { weightGrams: number; lengthCm: number | null; widthCm: number | null; heightCm: number | null };
  images: PublicImageDto[];
  variants: PublicVariantDto[];
}
```

Ekspor dari `dto/index.ts`.

### 1.2 ENV storage

`.env.example`:

```
# --- Object storage (S3-compatible: AWS S3, Cloudflare R2, MinIO) ------
S3_ENDPOINT=http://localhost:9010
S3_REGION=us-east-1
S3_BUCKET=khena-media
S3_ACCESS_KEY_ID=minioadmin
S3_SECRET_ACCESS_KEY=minioadmin
# Base URL publik file (CDN / bucket publik), tanpa trailing slash.
MEDIA_PUBLIC_BASE_URL=http://localhost:9010/khena-media
```

`.env.test`: sama, dengan bucket `khena-media-test` dan base URL `http://localhost:9010/khena-media-test`.
Tambahkan `storage: { endpoint, region, bucket, accessKeyId, secretAccessKey, publicBaseUrl }` ke `AppConfig`.

### 1.3 Port

```ts
// application/ports/file-storage.port.ts
export interface FileStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
}

// application/ports/file-type-detector.port.ts
/** Tipe file dari ISI (magic bytes), bukan dari nama/klaim client. */
export interface FileTypeDetector {
  detect(bytes: Uint8Array): Promise<{ mime: string; ext: string } | null>;
}
```

### 1.4 Adapter

`infrastructure/storage/bun-s3-file-storage.ts`:

```ts
/**
 * Object storage via Bun.S3Client (bawaan Bun, tanpa @aws-sdk). Satu kelas
 * untuk S3, R2, dan MinIO. Path-style dipakai karena MinIO lokal tidak
 * mendukung virtual-hosted style tanpa DNS wildcard.
 */
export class BunS3FileStorage implements FileStorage {
  private readonly client: Bun.S3Client;

  constructor(private readonly config: AppConfig["storage"]) {
    this.client = new Bun.S3Client({
      endpoint: config.endpoint,
      region: config.region,
      bucket: config.bucket,
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      virtualHostedStyle: false,
    });
  }

  async put(key: string, body: Uint8Array, contentType: string) {
    await this.client.write(key, body, { type: contentType });
  }

  async delete(key: string) {
    await this.client.delete(key);
  }

  publicUrl(key: string) {
    return `${this.config.publicBaseUrl}/${key}`;
  }
}
```

`infrastructure/storage/file-type-detector.ts`: `fileTypeFromBuffer` dari `file-type` → `{ mime, ext }` atau `null`.

Fake untuk test: `InMemoryFileStorage` (simpan Map key → bytes, bisa diset gagal), `FakeFileTypeDetector`.

**Selesai jika:** typecheck bersih. Uji manual singkat (script sementara, **jangan** di-commit): upload
1 file ke MinIO lewat `BunS3FileStorage`, buka `publicUrl` di browser → file tampil. Commit:
`feat(backend): dto katalog dan adapter object storage`.

---

## 2. Tahap 2 — Modul Kategori (CONTOH LENGKAP)

### 2.1 Domain `src/domain/catalog/category.ts`

```ts
import type { CategoryStatus } from "@khena/shared";
import { BusinessRuleError } from "../shared/errors";

export interface Category {
  id: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface CategoryWithCount extends Category {
  productCount: number;
}
```

`src/domain/shared/slug.ts` (dipakai kategori dan produk):

```ts
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Sofa & Kursi Tamu" → "sofa-kursi-tamu". */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function assertValidSlug(slug: string): void {
  if (!SLUG_PATTERN.test(slug) || slug.length > 120) {
    throw new BusinessRuleError("invalid slug");
  }
}
```

(`import { BusinessRuleError } from "./errors"` di file slug.)

`src/domain/catalog/category.repository.ts`:

```ts
export interface CategoryListQuery extends PageQuery {
  search?: string;
  status?: CategoryStatus;
}

export interface NewCategory {
  id: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
}

export interface CategoryRepository {
  findById(id: string): Promise<CategoryWithCount | null>;
  findBySlug(slug: string): Promise<Category | null>;
  list(query: CategoryListQuery): Promise<Paginated<CategoryWithCount>>;
  create(data: NewCategory, actor: Actor): Promise<Category>;
  update(id: string, patch: Partial<Omit<NewCategory, "id">>, actor: Actor): Promise<Category>;
  softDelete(id: string, actor: Actor): Promise<void>;
  countActiveProducts(id: string): Promise<number>;
}
```

### 2.2 Schema `src/infrastructure/db/schema/catalog.ts` (bagian kategori)

```ts
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().$type<CategoryStatus>(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...auditColumns,
  },
  (t) => [
    uniqueIndex("categories_slug_unique").on(t.slug).where(sql`${t.deletedAt} is null`),
    index("categories_deleted_at_idx").on(t.deletedAt),
  ],
);
```

### 2.3 Repository `src/infrastructure/db/repositories/drizzle-category.repository.ts`

```ts
export class DrizzleCategoryRepository implements CategoryRepository {
  constructor(private readonly db: DbExecutor) {}

  // Jumlah produk aktif per kategori, dipakai list & detail.
  private productCount = sql<number>`(
    select cast(count(*) as integer) from ${products}
    where ${products.categoryId} = ${categories.id} and ${products.deletedAt} is null
  )`;

  async findById(id: string) {
    const [row] = await this.db
      .select({ ...getTableColumns(categories), productCount: this.productCount })
      .from(categories)
      .where(and(eq(categories.id, id), notDeleted(categories)))
      .limit(1);
    return row ? toCategoryWithCount(row) : null;
  }

  async list(query: CategoryListQuery) {
    const where = and(
      notDeleted(categories),
      query.status ? eq(categories.status, query.status) : undefined,
      query.search ? ilike(categories.name, `%${escapeLike(query.search)}%`) : undefined,
    );
    const [items, [{ total }]] = await Promise.all([
      this.db
        .select({ ...getTableColumns(categories), productCount: this.productCount })
        .from(categories)
        .where(where)
        .orderBy(asc(categories.sortOrder), asc(categories.name))
        .limit(query.limit)
        .offset(offsetOf(query)),
      this.db.select({ total: countAll }).from(categories).where(where),
    ]);
    return { items: items.map(toCategoryWithCount), total, page: query.page, limit: query.limit };
  }

  async create(data: NewCategory, actor: Actor) {
    const [row] = await this.db.insert(categories).values({ ...data, ...auditInsert(actor) }).returning();
    return toCategory(row);
  }

  async update(id: string, patch: Partial<Omit<NewCategory, "id">>, actor: Actor) {
    const [row] = await this.db
      .update(categories)
      .set({ ...patch, ...auditUpdate(actor) })
      .where(and(eq(categories.id, id), notDeleted(categories)))
      .returning();
    if (!row) throw new NotFoundError("category not found");
    return toCategory(row);
  }

  async softDelete(id: string, actor: Actor) {
    await this.db.update(categories).set(auditDelete(actor)).where(and(eq(categories.id, id), notDeleted(categories)));
  }

  // findBySlug, countActiveProducts: pola sama.
}
```

Catatan:

- `escapeLike()` (tambahkan ke `query-helpers.ts`) meng-escape `%`, `_`, dan `\` dari input pencarian.
- `toCategory`/`toCategoryWithCount` memetakan baris Drizzle ke tipe domain (status di-cast lewat
  `$type<>` di schema, bukan `as`).
- Destructuring `[{ total }]` melanggar `noUncheckedIndexedAccess`. Tulis `const [countRow] = ...; const total = countRow?.total ?? 0;`.
  Contoh di atas diringkas; **kode sungguhan wajib lolos typecheck**.

### 2.4 Use case `src/application/catalog/`

| File | `name` | Input | Aturan |
|---|---|---|---|
| `list-categories.use-case.ts` | `catalog.category.list` | `CategoryListQuery` | - |
| `get-category.use-case.ts` | `catalog.category.get` | `{ id }` | tidak ada → `NotFoundError("category not found")` |
| `create-category.use-case.ts` | `catalog.category.create` | `{ name, slug?, status, sortOrder? }` | slug kosong → `slugify(name)`; `assertValidSlug`; slug dipakai → `ConflictError("slug already exists")`; id dari `IdGenerator` |
| `update-category.use-case.ts` | `catalog.category.update` | `{ id, name?, slug?, status?, sortOrder? }` | tidak ada → 404; slug berubah → validasi + cek duplikat (kecuali dirinya) |
| `delete-category.use-case.ts` | `catalog.category.delete` | `{ id }` | tidak ada → 404; masih punya produk aktif → `ConflictError("category has products")` |

Contoh `create-category.use-case.ts`:

```ts
export class CreateCategoryUseCase implements UseCase<CreateCategoryInput, CategoryWithCount> {
  readonly name = "catalog.category.create";

  constructor(private readonly deps: { categories: CategoryRepository; ids: IdGenerator }) {}

  async execute(input: CreateCategoryInput, ctx: ActionContext): Promise<CategoryWithCount> {
    const slug = input.slug?.trim() || slugify(input.name);
    assertValidSlug(slug);
    if (await this.deps.categories.findBySlug(slug)) {
      throw new ConflictError("slug already exists");
    }
    const created = await this.deps.categories.create(
      { id: this.deps.ids.next(), name: input.name.trim(), slug, status: input.status, sortOrder: input.sortOrder ?? 0 },
      ctx.actor,
    );
    return { ...created, productCount: 0 };
  }
}
```

### 2.5 Mapper & controller

`presentation/http/modules/catalog/category.mapper.ts`:

```ts
export function toCategoryDto(c: CategoryWithCount): CategoryDto {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    status: c.status,
    sortOrder: c.sortOrder,
    productCount: c.productCount,
    createdAt: c.createdAt.toISOString(),
    createdBy: c.createdBy,
    updatedAt: c.updatedAt.toISOString(),
    updatedBy: c.updatedBy,
  };
}
```

`presentation/http/modules/catalog/catalog.schemas.ts` berisi skema Elysia DTO (mis.
`categoryDtoSchema = t.Object({...})`) yang bentuknya **persis** sama dengan DTO shared. Kalau mapper
mengembalikan `CategoryDto` dan skema berbeda, TypeScript akan error di handler: itu penjaga konsistensi.

`presentation/http/modules/catalog/admin-category.controller.ts`:

```ts
export const adminCategoryController = (c: Container) => {
  const uc = c.useCases.catalog;
  return new Elysia({ name: "admin-category-controller", prefix: "/admin/categories" })
    .use(adminSessionPlugin(c))
    .get(
      "/",
      async ({ query, request }) => {
        const result = await runAction(c.logger, uc.listCategories, { ...toPageQuery(query), search: query.search, status: query.status }, contextOf(request));
        return toListBody(result, toCategoryDto);
      },
      {
        requirePermission: "category.read",
        query: t.Object({ ...paginationQuery, search: t.Optional(t.String({ maxLength: 100 })), status: t.Optional(categoryStatusSchema) }),
        response: { 200: listEnvelope(categoryDtoSchema), ...errorResponses },
      },
    )
    .post(
      "/",
      async ({ body, request, set }) => {
        const created = await runAction(c.logger, uc.createCategory, body, contextOf(request), { entityId: (x) => x.id });
        set.status = 201;
        return { data: toCategoryDto(created) };
      },
      {
        requirePermission: "category.create",
        parse: "json",
        body: t.Object({
          name: t.String({ minLength: 2, maxLength: 120 }),
          slug: t.Optional(t.String({ maxLength: 120 })),
          status: categoryStatusSchema,
          sortOrder: t.Optional(t.Integer({ minimum: 0, maximum: 100000 })),
        }),
        response: { 201: dataEnvelope(categoryDtoSchema), ...errorResponses },
      },
    );
  // GET /:id, PATCH /:id, DELETE /:id dengan pola yang sama.
};
```

`categoryStatusSchema = t.Union(CATEGORY_STATUSES.map((s) => t.Literal(s)))`. Buat helper
`literalUnion(values)` di `schemas/common.ts` supaya dipakai ulang untuk semua enum.

Endpoint publik `presentation/http/modules/catalog/public-category.controller.ts`:
`GET /categories` → hanya `published` dan tidak terhapus, urut `sortOrder, name`, `listEnvelope(PublicCategoryDto)`.
Tanpa guard. Use case `catalog.public_category.list`.

### 2.6 Test

`tests/fakes/in-memory-category.repository.ts` + test untuk **setiap** use case kategori:

| Use case | Kasus minimal |
|---|---|
| create | slug otomatis dari nama; slug custom tidak valid → `BusinessRuleError`; slug duplikat → `ConflictError`; `createdBy` = actor string |
| update | 404; slug duplikat milik kategori lain → 409; slug sama dengan dirinya → OK |
| delete | 404; punya produk → 409; sukses → `deletedBy` terisi |
| list/get | filter status & search; 404 |

`domain/shared/slug.test.ts`: aksen, simbol, spasi ganda, potong 120.

**Selesai jika:** migrasi `catalog_categories` dibuat & dijalankan; `bun run verify` hijau; uji manual
(cookie admin + CSRF dari checklist 04 §9): buat, ubah, list, hapus kategori; `GET /api/categories`
hanya menampilkan yang `published`. Commit: `feat(backend): modul kategori`.

---

## 3. Tahap 3 — Warna

Tiru tahap 2.

| Item | Ketentuan |
|---|---|
| Tabel `colors` | `id`, `name` varchar(60), `hex_code` varchar(7) (format `#RRGGBB` huruf besar), audit. Partial unique `lower(name)` |
| Domain | `normalizeHexCode("#a1b2c3")` → `"#A1B2C3"`; format salah → `BusinessRuleError("invalid hex code")` |
| Use case | `catalog.color.list/get/create/update/delete`. Nama duplikat → 409 `color name already exists`. Hapus warna yang dipakai varian aktif → 409 `color is in use` |
| Endpoint admin | `/admin/colors` CRUD, permission `color.*` |
| Endpoint publik | tidak ada (warna ikut di DTO varian) |

**Selesai jika:** `bun run verify` hijau + uji manual CRUD. Commit: `feat(backend): modul warna`.

---

## 4. Tahap 4 — Produk, varian, stok

### 4.1 Tabel

| Tabel | Kolom | Index/aturan |
|---|---|---|
| `products` | `id`, `category_id` FK, `name` varchar(200), `slug` varchar(120), `base_sku` varchar(40), `description` text, `materials` text null, `status` varchar(30), `weight_grams` integer, `length_cm`/`width_cm`/`height_cm` integer null, `min_stock_alert` integer default 0, audit | partial unique `slug`, partial unique `base_sku`, index `category_id`, index `status` |
| `product_variants` | `id`, `product_id` FK, `sku` varchar(64), `color_id` FK null, `price` bigint(number), `compare_at_price` bigint(number) null, `visibility` varchar(30), `sort_order` integer, audit | partial unique `sku`, index `product_id`, index `color_id` |
| `stock_movements` | `id`, `variant_id` FK, `quantity` integer (≠ 0), `reason` varchar(30), `reference_id` uuid null, `note` varchar(500) null, audit | index `(variant_id, created_at)`. **Append-only** (00 §5.3): repository tidak punya method update/delete |

### 4.2 Aturan domain (`domain/catalog/product.ts`, `variant.ts`, `stock.ts`) + test

| Aturan | Error |
|---|---|
| `baseSku` cocok `^[A-Z0-9]+(-[A-Z0-9]+)*$`, maks 40 (input di-uppercase dulu) | `BusinessRuleError("invalid base sku")` |
| SKU varian **diawali** `<baseSku>-` dan cocok pola yang sama, maks 64 | `BusinessRuleError("variant sku must start with <baseSku>-")` |
| SKU varian dalam satu request tidak boleh dobel | `BusinessRuleError("duplicate variant sku in request")` |
| `price` integer > 0, maks 1.000.000.000 | `BusinessRuleError("invalid price")` |
| `compareAtPrice` null atau > `price` | `BusinessRuleError("compare at price must be greater than price")` |
| `weightGrams` integer 1–1.000.000 | `BusinessRuleError("invalid weight")` |
| Produk `published` wajib punya ≥ 1 varian `visible` yang aktif | `BusinessRuleError("published product requires a visible variant")` |
| Stok tidak boleh negatif setelah perubahan (`currentStock + quantity >= 0`) | `BusinessRuleError("insufficient stock for <sku>")` |
| `quantity` penyesuaian ≠ 0, integer, \|q\| ≤ 100.000 | `BusinessRuleError("invalid quantity")` |

### 4.3 Repository

- `ProductRepository`: `findById` (dengan kategori), `findBySlug`, `findByBaseSku`, `list(query: { search?, categoryId?, status?, page, limit })`
  mengembalikan item ringkas (variantCount, totalStock, min/maxPrice, thumbnail key), `create`, `update`, `softDelete`.
- `VariantRepository`: `listByProduct`, `findById`, `findBySkus(skus)`, `createMany`, `update`, `softDelete`,
  `softDeleteByProduct`, **`lockForUpdate(ids)`** (`select ... for update` urut id, dipakai checkout di 06).
- `StockRepository`: `append(entries: NewStockMovement[], actor)`, `balances(variantIds)` → `Map<id, number>`
  (`coalesce(sum(quantity), 0)` group by variant), `listByVariant(variantId, PageQuery)` dengan `balanceAfter`
  (window function `sum(quantity) over (order by created_at, id)`).

### 4.4 Use case

| `name` | Input | Aturan khusus |
|---|---|---|
| `catalog.product.list` / `.get` | | `get` mengembalikan detail + varian (dengan stok) + gambar |
| `catalog.product.create` | `{ categoryId, name, slug?, baseSku, description, materials?, status, weightGrams, lengthCm?, widthCm?, heightCm?, minStockAlert?, variants: [{ sku, colorId?, price, compareAtPrice?, visibility, initialStock }] }` (varian 1–50) | Kategori & warna harus ada; slug/baseSku/SKU unik (409); **satu UoW**: insert produk, varian, dan `stock_movements` `reason: "initial"` untuk `initialStock > 0` |
| `catalog.product.update` | field produk (tanpa varian) | Kalau status menjadi `published`, cek aturan varian visible; ubah `baseSku` **ditolak** kalau sudah punya varian (`BusinessRuleError("base sku cannot be changed")`) |
| `catalog.product.delete` | `{ id }` | Satu UoW: soft delete produk, semua varian, semua gambar. Ledger tidak disentuh |
| `catalog.variant.create` | `{ productId, ...varian }` | Aturan SKU; `initialStock` → ledger `initial` |
| `catalog.variant.update` | `{ id, colorId?, price?, compareAtPrice?, visibility?, sortOrder? }` | SKU **tidak bisa** diubah. Menyembunyikan varian visible terakhir dari produk `published` → `BusinessRuleError` |
| `catalog.variant.delete` | `{ id }` | Varian aktif terakhir dari produk → `BusinessRuleError("product must have at least one variant")` |
| `catalog.stock.adjust` | `{ variantId, quantity, note }` (`note` wajib 3–500) | Satu UoW: `lockForUpdate([variantId])` → `balances` → cek tidak negatif → `append` `reason: "adjustment"`. Return `{ variantId, stock }` |
| `catalog.stock.list_movements` | `{ variantId, page, limit }` | 404 kalau varian tidak ada |

### 4.5 Endpoint admin

| Method | Path | Permission |
|---|---|---|
| GET | `/admin/products` (`search`, `categoryId`, `status`, pagination) | `product.read` |
| GET | `/admin/products/:id` | `product.read` |
| POST | `/admin/products` | `product.create` |
| PATCH | `/admin/products/:id` | `product.update` |
| DELETE | `/admin/products/:id` | `product.delete` |
| POST | `/admin/products/:id/variants` | `product.update` |
| PATCH | `/admin/variants/:id` | `product.update` |
| DELETE | `/admin/variants/:id` | `product.update` |
| POST | `/admin/variants/:id/stock-adjustments` | `stock.create` |
| GET | `/admin/variants/:id/stock-movements` | `stock.read` |

Semua `POST`/`PATCH` memakai `parse: "json"` dan skema body lengkap (string dengan `maxLength`, angka
`t.Integer` dengan batas, uuid `format: "uuid"`).

**Selesai jika:** migrasi `catalog_products` dijalankan; `bun run verify` hijau (semua aturan 4.2 dan use
case 4.4 punya test); uji manual: buat produk 2 varian dengan stok awal 5 → detail menampilkan stok 5;
adjust −6 → 400 `insufficient stock`; adjust −2 → stok 3; riwayat movement menampilkan `balanceAfter`
5 lalu 3; `created_by` setiap baris = `admin:<id>`. Commit: `feat(backend): modul produk, varian, dan stok`.

---

## 5. Tahap 5 — Gambar produk

### 5.1 Tabel `product_images`

`id`, `product_id` FK, `variant_id` FK null, `object_key` varchar(500), `mime_type` varchar(100),
`size_bytes` integer, `alt_text` varchar(255) null, `sort_order` integer, audit. Index `product_id`, `variant_id`.

### 5.2 Use case `catalog.product_image.upload`

Input: `{ productId, variantId?, altText?, files: { bytes: Uint8Array; originalName: string }[] }`.

| Langkah | Aturan |
|---|---|
| 1 | Produk harus ada (404). `variantId` (kalau ada) harus varian aktif milik produk ini (`BusinessRuleError("variant does not belong to product")`) |
| 2 | 1–10 file. File > 5 MB (5 × 1024 × 1024) → `PayloadTooLargeError("file too large")` |
| 3 | `FileTypeDetector.detect` setiap file. Hanya `image/jpeg`, `image/png`, `image/webp`. Selain itu / null → `UnsupportedMediaTypeError("unsupported file type")`. **Semua** file divalidasi sebelum ada yang di-upload |
| 4 | Key: `products/<productId>/<ids.next()>.<ext>`. Upload semua file (`FileStorage.put`) |
| 5 | Satu UoW: insert baris `product_images` (`sortOrder` lanjut dari maksimum yang ada) |
| 6 | Kalau langkah 5 gagal: hapus semua objek yang sudah ter-upload (best effort, error penghapusan dicatat `warn`, error asli dilempar ulang) |

Output: `ProductImageDto[]`.

Use case lain: `catalog.product_image.update` (`altText`, `sortOrder`, `variantId`), `catalog.product_image.delete`
(soft delete baris; **objek di storage tidak dihapus**, sama dengan media lama, supaya jejak audit lengkap).

### 5.3 Endpoint

| Method | Path | Permission | Body |
|---|---|---|---|
| POST | `/admin/products/:id/images` | `product.update` | `multipart/form-data`: `files` (`t.Files({ minItems: 1, maxItems: 10 })`), `variantId?`, `altText?` |
| PATCH | `/admin/product-images/:id` | `product.update` | JSON |
| DELETE | `/admin/product-images/:id` | `product.update` | - |

Controller mengubah `File` menjadi `{ bytes: new Uint8Array(await file.arrayBuffer()), originalName: file.name }`
sebelum memanggil use case (application tidak mengenal tipe `File`). Jangan memakai `file.type` dari client.

> Endpoint upload memakai `multipart/form-data`, jadi `parse: "json"` tidak dipakai. CSRF tetap wajib
> (otomatis dari `requirePermission`).

**Selesai jika:** migrasi `catalog_product_images`; `bun run verify` hijau (test: file terlalu besar, tipe
PDF ditolak walau namanya `.jpg`, varian produk lain ditolak, rollback menghapus objek); uji manual upload
2 gambar → URL terbuka di browser; upload file `.txt` diganti nama `.png` → 415.
Commit: `feat(backend): upload gambar produk ke object storage`.

---

## 6. Tahap 6 — API publik katalog

Untuk query baca storefront yang menggabungkan banyak tabel, buat **read model** (bukan repository domain):

- Port `application/ports/public-catalog.query.ts`: `PublicCatalogQuery` dengan `listProducts(q)` dan
  `getProductBySlug(slug)` yang langsung mengembalikan bentuk read model (tanpa URL; URL diisi use case
  lewat `FileStorage.publicUrl`).
- Implementasi `infrastructure/db/queries/drizzle-public-catalog.query.ts`.

| Method | Path | Use case | Aturan |
|---|---|---|---|
| GET | `/products` | `catalog.public_product.list` | Query: `search?` (nama), `category?` (slug), `sort?` (`newest` default, `price_asc`, `price_desc`, `name`), `page`, `limit` (default **12**, maks 48). Hanya produk `published`, tidak terhapus, kategori `published` dan tidak terhapus, punya ≥ 1 varian `visible` aktif. `price`/`compareAtPrice` dari varian visible termurah; `image` = gambar produk pertama (`sort_order`, lalu `created_at`); `inStock` = ada varian visible dengan stok > 0 |
| GET | `/products/:slug` | `catalog.public_product.get` | Syarat sama; kalau tidak memenuhi → 404 `product not found`. Varian: hanya `visible` aktif, urut `sort_order`. `images` = gambar tanpa `variantId`; gambar dengan `variantId` masuk ke varian masing-masing |

Respons publik **tidak** memuat kolom audit, `baseSku`, `minStockAlert`, atau data internal lain.

**Selesai jika:** `bun run verify` hijau (test use case dengan fake query: produk draft tidak muncul,
varian hidden tidak muncul, URL gambar dibentuk dari `publicUrl`); uji manual `curl` kedua endpoint dengan
data seed. Commit: `feat(backend): api publik katalog`.

---

## 7. Tahap 7 — Seed contoh & integration test

### 7.1 Seed `--sample`

Lengkapi `scripts/seed.ts` untuk `--sample` (idempoten berdasarkan slug/SKU, actor `system`):

- Kategori `published`: Sofa (`sofa`), Meja (`meja`), Kursi (`kursi`); `draft`: Lemari (`lemari`).
- Warna: Hitam `#000000`, Putih `#FFFFFF`, Natural Oak `#C8A165`.
- Produk `published`: **Sofa Alpha** (`SOFA-001`, varian `SOFA-001-BLK` Rp4.500.000 coret Rp5.000.000 stok 7,
  `SOFA-001-WHT` Rp4.500.000 stok 0), **Meja Beta** (`MEJA-001`, `MEJA-001-OAK` Rp2.250.000 stok 3),
  **Kursi Gamma** (`KURSI-001`, `KURSI-001-BLK` Rp750.000 stok 20, `KURSI-001-OAK` hidden stok 5).
  Produk `draft`: **Lemari Delta** (`LEMARI-001`, satu varian stok 2).
- Berat: sofa 40.000 g, meja 25.000 g, kursi 6.000 g, lemari 60.000 g.
- Gambar tidak di-seed (e2e mengunggah sendiri bila perlu).

Data ini dipakai e2e instruksi 07/08. **Jangan** mengubah nama/SKU/harga tanpa memperbarui e2e.

### 7.2 Integration test (`*.int.test.ts`, DB `khena_test`)

Jalankan `bun run --cwd apps/backend db:reset:test` sebelum `test:integration`.

| File | Kasus |
|---|---|
| `drizzle-category.repository.int.test.ts` | partial unique: slug kategori yang di-soft delete boleh dipakai lagi; `list` tidak mengembalikan yang terhapus |
| `drizzle-stock.repository.int.test.ts` | `balances` = sum; `listByVariant` menghitung `balanceAfter` berurutan |
| `drizzle-unit-of-work.int.test.ts` | error di dalam `run()` me-rollback insert produk + varian |

**Selesai jika:** `bun run --cwd apps/backend test:integration` hijau dan `bun run verify` hijau.
Perbarui `apps/backend/README.md` (modul katalog, aturan stok, upload) dan status 05 di
`docs/instruksi/README.md`. Commit: `test(backend): seed contoh katalog dan integration test`.

---

## 8. Di Luar Scope (JANGAN dikerjakan)

- Room type, finish, collection, care instruction, media library dengan folder, upload multipart besar,
  import/export CSV → instruksi 09.
- Mengubah ukuran/kompres gambar (thumbnail), CDN.
- Pencarian full-text / fuzzy.
- Menghapus objek storage saat gambar di-soft delete.
