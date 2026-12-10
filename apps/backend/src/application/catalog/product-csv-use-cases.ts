import { PRODUCT_STATUSES, VARIANT_VISIBILITIES } from "@khena/shared";
import type { CareInstructionRepository } from "../../domain/catalog/care-instruction";
import type { CategoryRepository } from "../../domain/catalog/category.repository";
import type { ColorRepository } from "../../domain/catalog/color.repository";
import type { ProductRepository } from "../../domain/catalog/product.repository";
import type { ProductImageRepository } from "../../domain/catalog/product-image.repository";
import type { StockRepository } from "../../domain/catalog/stock.repository";
import type { VariantRepository } from "../../domain/catalog/variant.repository";
import type { CollectionRepository } from "../../domain/collection/collection.repository";
import type { MediaRepository } from "../../domain/media/media.repository";
import { BusinessRuleError, DomainError, NotFoundError } from "../../domain/shared/errors";
import type { CsvCodec } from "../ports/csv-codec.port";
import type { FileStorage } from "../ports/file-storage.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import type { CreateProductInput, CreateProductUseCase } from "./create-product.use-case";
import {
  CSV_LIST_SEPARATOR,
  colorCsvKey,
  OPTIONAL_PRODUCT_CSV_COLUMNS,
  objectKeyFromUrl,
  PRODUCT_CSV_COLUMNS,
  splitCsvList,
} from "./product-csv";

const ALL = { page: 1, limit: 100_000 } as const;

export class ExportProductsCsvUseCase implements UseCase<undefined, string> {
  readonly name = "catalog.product.export_csv";

  constructor(
    private readonly deps: {
      products: ProductRepository;
      variants: VariantRepository;
      stock: StockRepository;
      productImages: ProductImageRepository;
      media: MediaRepository;
      careInstructions: CareInstructionRepository;
      collections: CollectionRepository;
      colors: ColorRepository;
      storage: FileStorage;
      csv: CsvCodec;
    },
  ) {}

  async execute(): Promise<string> {
    const { storage } = this.deps;
    const products = await this.deps.products.listAllActive();
    const allCare = new Map((await this.deps.careInstructions.listAll()).map((c) => [c.id, c]));
    const colors = new Map((await this.deps.colors.list(ALL)).items.map((c) => [c.id, c]));

    // variantId → slug collection (satu produk = satu collection dari sudut pandang CSV).
    const slugByVariant = new Map<string, string>();
    for (const collection of (await this.deps.collections.list(ALL)).items) {
      for (const item of await this.deps.collections.listItems(collection.id)) {
        slugByVariant.set(item.variantId, collection.slug);
      }
    }

    const urlOf = async (mediaId: string | null) => {
      const file = mediaId ? await this.deps.media.findById(mediaId) : null;
      return file ? storage.publicUrl(file.objectKey) : "";
    };

    const rows: Record<string, string | number>[] = [];
    for (const { category, ...product } of products) {
      const variants = await this.deps.variants.listByProduct(product.id);
      const balances = await this.deps.stock.balances(variants.map((v) => v.id));
      const images = await this.deps.productImages.listByProduct(product.id);
      const careIds = await this.deps.products.listCareInstructionIds(product.id);
      const showcaseIds = await this.deps.products.listMediaIds(product.id);
      const showcaseUrls = (await Promise.all(showcaseIds.map(urlOf))).filter(Boolean);
      const common = {
        productName: product.name,
        baseSku: product.baseSku,
        categoryName: category.name,
        status: product.status,
        description: product.description,
        materialInformation: product.materials ?? "",
        lowStockAlert: product.minStockAlert,
        careInstructions: careIds
          .map((id) => allCare.get(id)?.instruction)
          .filter(Boolean)
          .join(CSV_LIST_SEPARATOR),
        productDimensionWidth: product.widthCm ?? "",
        productDimensionDepth: product.depthCm ?? "",
        productDimensionHeight: product.heightCm ?? "",
        productDimensionWeight: product.weightGrams,
        productDimensionImageUrl: await urlOf(product.productDimensionMediaId),
        boxDimensionWidth: product.boxWidthCm ?? "",
        boxDimensionDepth: product.boxDepthCm ?? "",
        boxDimensionHeight: product.boxHeightCm ?? "",
        boxDimensionWeight: product.boxWeightGrams ?? "",
        boxDimensionImageUrl: await urlOf(product.boxDimensionMediaId),
        mediaUrls: showcaseUrls.join(CSV_LIST_SEPARATOR),
      };
      for (const variant of variants) {
        const color = variant.colorId ? colors.get(variant.colorId) : undefined;
        rows.push({
          ...common,
          collectionSlug: slugByVariant.get(variant.id) ?? "",
          variantSku: variant.sku,
          variantColor: color ? colorCsvKey(color.name, color.finish?.name) : "",
          variantVisibility: variant.visibility,
          variantPrice: variant.price,
          variantCapitalPrice: variant.capitalPrice,
          variantDiscountPercent: variant.discountPercent ?? "",
          variantMarketplacePrice: variant.marketplacePrice ?? "",
          variantInitialStock: balances.get(variant.id) ?? 0,
          variantImageUrls: images
            .filter((image) => image.variantId === variant.id)
            .map((image) => storage.publicUrl(image.objectKey))
            .join(CSV_LIST_SEPARATOR),
        });
      }
    }
    return this.deps.csv.stringify(rows, PRODUCT_CSV_COLUMNS);
  }
}

export interface ImportRowResult {
  /** Nomor baris di file (header = 1) tempat produk ini pertama muncul. */
  row: number;
  baseSku: string;
  status: "success" | "failed";
  productId?: string;
  error?: string;
}

export interface ImportSummary {
  /** Jumlah produk (grup baseSku), bukan jumlah baris. */
  total: number;
  success: number;
  failed: number;
  results: ImportRowResult[];
}

type CsvRow = Record<string, string>;

interface Lookups {
  categories: Map<string, string[]>;
  colors: Map<string, string[]>;
  care: Map<string, string[]>;
  mediaByKey: Map<string, string>;
  collections: Map<string, string>;
}

function requireString(value: string | undefined, label: string): string {
  const v = (value ?? "").trim();
  if (!v) throw new BusinessRuleError(`${label} wajib diisi`);
  return v;
}

function parseNumber(value: string | undefined, label: string, required: boolean) {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    if (required) throw new BusinessRuleError(`${label} wajib diisi`);
    return undefined;
  }
  const n = Number(trimmed);
  if (Number.isNaN(n)) throw new BusinessRuleError(`${label} harus berupa angka, dapat "${value}"`);
  return n;
}

function pushTo(map: Map<string, string[]>, key: string, id: string) {
  map.set(key, [...(map.get(key) ?? []), id]);
}

export class ImportProductsCsvUseCase implements UseCase<string, ImportSummary> {
  readonly name = "catalog.product.import_csv";

  constructor(
    private readonly deps: {
      createProduct: CreateProductUseCase;
      categories: CategoryRepository;
      colors: ColorRepository;
      careInstructions: CareInstructionRepository;
      collections: CollectionRepository;
      media: MediaRepository;
      storage: FileStorage;
      csv: CsvCodec;
    },
  ) {}

  async execute(csvText: string, ctx: ActionContext): Promise<ImportSummary> {
    let records: CsvRow[];
    try {
      records = this.deps.csv.parse(csvText);
    } catch (error) {
      throw new BusinessRuleError(
        `csv tidak valid: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (records.length === 0) throw new BusinessRuleError("csv kosong");
    const header = Object.keys(records[0] as CsvRow);
    const missing = PRODUCT_CSV_COLUMNS.filter(
      (c) => !OPTIONAL_PRODUCT_CSV_COLUMNS.has(c) && !header.includes(c),
    );
    if (missing.length > 0)
      throw new BusinessRuleError(`kolom CSV tidak lengkap: ${missing.join(", ")}`);

    const lookups = await this.buildLookups(records);

    // Kelompokkan per baseSku (urutan kemunculan pertama dipertahankan); baris 1 = header.
    const groups = new Map<string, { row: number; rows: CsvRow[] }>();
    for (const [index, record] of records.entries()) {
      const baseSku = record.baseSku ?? "";
      const group = groups.get(baseSku) ?? { row: index + 2, rows: [] };
      group.rows.push(record);
      groups.set(baseSku, group);
    }

    const results: ImportRowResult[] = [];
    for (const [baseSku, group] of groups) {
      try {
        const input = this.buildInput(group.rows, lookups);
        const created = await this.deps.createProduct.execute(input, ctx);
        results.push({ row: group.row, baseSku, status: "success", productId: created.product.id });
      } catch (error) {
        const message =
          error instanceof DomainError || error instanceof Error ? error.message : String(error);
        results.push({ row: group.row, baseSku, status: "failed", error: message });
      }
    }
    const failed = results.filter((r) => r.status === "failed").length;
    return { total: groups.size, success: results.length - failed, failed, results };
  }

  private async buildLookups(records: CsvRow[]): Promise<Lookups> {
    const { storage } = this.deps;
    const categories = new Map<string, string[]>();
    for (const c of (await this.deps.categories.list(ALL)).items) pushTo(categories, c.name, c.id);
    const colors = new Map<string, string[]>();
    for (const c of (await this.deps.colors.list(ALL)).items) {
      pushTo(colors, colorCsvKey(c.name, c.finish?.name), c.id);
    }
    const care = new Map<string, string[]>();
    for (const c of await this.deps.careInstructions.listAll()) pushTo(care, c.instruction, c.id);

    const slugs = new Set(records.map((r) => (r.collectionSlug ?? "").trim()).filter(Boolean));
    const collections = new Map<string, string>();
    for (const slug of slugs) {
      const found = await this.deps.collections.findBySlug(slug);
      if (found) collections.set(slug, found.id);
    }

    const keys = new Set<string>();
    const addKey = (url: string | undefined) => {
      const key = url ? objectKeyFromUrl(storage, url) : null;
      if (key) keys.add(key);
    };
    for (const r of records) {
      addKey(r.productDimensionImageUrl);
      addKey(r.boxDimensionImageUrl);
      for (const url of splitCsvList(r.mediaUrls)) addKey(url);
      for (const url of splitCsvList(r.variantImageUrls)) addKey(url);
    }
    const mediaByKey = new Map(
      (await this.deps.media.findByObjectKeys([...keys])).map((m) => [m.objectKey, m.id]),
    );
    return { categories, colors, care, mediaByKey, collections };
  }

  private resolveUnique(map: Map<string, string[]>, key: string, label: string): string {
    const ids = map.get(key) ?? [];
    if (ids.length === 0) throw new NotFoundError(`${label} "${key}" not found`);
    if (ids.length > 1)
      throw new BusinessRuleError(`${label} "${key}" ambiguous (${ids.length} matches)`);
    return ids[0] as string;
  }

  private buildInput(rows: CsvRow[], lookups: Lookups): CreateProductInput {
    const first = rows[0];
    if (!first) throw new BusinessRuleError("grup baseSku kosong");
    const { storage } = this.deps;

    const media = (url: string | undefined, label: string): string => {
      const key = url ? objectKeyFromUrl(storage, url) : null;
      const id = key ? lookups.mediaByKey.get(key) : undefined;
      if (!id) throw new NotFoundError(`${label} "${url ?? ""}" not found`);
      return id;
    };
    const optionalMedia = (url: string | undefined, label: string) =>
      (url ?? "").trim() ? media(url, label) : null;

    const status = requireString(first.status, "status");
    if (!(PRODUCT_STATUSES as readonly string[]).includes(status)) {
      throw new BusinessRuleError(`status "${status}" tidak valid`);
    }

    const collectionSlug = (first.collectionSlug ?? "").trim();
    let collectionId: string | undefined;
    if (collectionSlug) {
      collectionId = lookups.collections.get(collectionSlug);
      if (!collectionId) throw new NotFoundError(`collection "${collectionSlug}" not found`);
    }

    const num = (key: string, label: string, required = false) =>
      parseNumber(first[key], label, required);
    const boxWeight = num("boxDimensionWeight", "boxDimensionWeight");

    return {
      categoryId: this.resolveUnique(
        lookups.categories,
        requireString(first.categoryName, "categoryName"),
        "category",
      ),
      name: requireString(first.productName, "productName"),
      baseSku: requireString(first.baseSku, "baseSku"),
      description: first.description ?? "",
      materials: (first.materialInformation ?? "").trim() || null,
      status: status as CreateProductInput["status"],
      minStockAlert: num("lowStockAlert", "lowStockAlert"),
      collectionId,
      careInstructionIds: splitCsvList(first.careInstructions).map((text) =>
        this.resolveUnique(lookups.care, text, "care instruction"),
      ),
      mediaIds: splitCsvList(first.mediaUrls).map((url) => media(url, "media")),
      productDimension: {
        widthCm: num("productDimensionWidth", "productDimensionWidth") ?? null,
        depthCm: num("productDimensionDepth", "productDimensionDepth") ?? null,
        heightCm: num("productDimensionHeight", "productDimensionHeight") ?? null,
        weightGrams: num("productDimensionWeight", "productDimensionWeight", true),
        mediaId: optionalMedia(first.productDimensionImageUrl, "productDimensionImageUrl"),
      },
      boxDimension: {
        widthCm: num("boxDimensionWidth", "boxDimensionWidth") ?? null,
        depthCm: num("boxDimensionDepth", "boxDimensionDepth") ?? null,
        heightCm: num("boxDimensionHeight", "boxDimensionHeight") ?? null,
        weightGrams: boxWeight ?? null,
        mediaId: optionalMedia(first.boxDimensionImageUrl, "boxDimensionImageUrl"),
      },
      variants: rows.map((row) => {
        const visibility = requireString(row.variantVisibility, "variantVisibility");
        if (!(VARIANT_VISIBILITIES as readonly string[]).includes(visibility)) {
          throw new BusinessRuleError(`variantVisibility "${visibility}" tidak valid`);
        }
        const colorKey = (row.variantColor ?? "").trim();
        const field = (key: string, required = false) => parseNumber(row[key], key, required);
        return {
          sku: requireString(row.variantSku, "variantSku"),
          colorId: colorKey ? this.resolveUnique(lookups.colors, colorKey, "color") : null,
          visibility: visibility as "visible" | "hidden",
          price: field("variantPrice", true) as number,
          capitalPrice: field("variantCapitalPrice"),
          discountPercent: field("variantDiscountPercent") ?? null,
          marketplacePrice: field("variantMarketplacePrice") ?? null,
          initialStock: field("variantInitialStock"),
          imageMediaIds: splitCsvList(row.variantImageUrls).map((url) =>
            media(url, "variant image"),
          ),
        };
      }),
    };
  }
}
