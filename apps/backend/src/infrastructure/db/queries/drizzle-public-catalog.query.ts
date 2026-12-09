import { type SQL, sql } from "drizzle-orm";
import type {
  PublicCatalogQuery,
  PublicImageRow,
  PublicProductDetailRow,
  PublicProductListQuery,
  PublicProductRow,
  PublicProductSort,
  PublicVariantRow,
} from "../../../application/ports/public-catalog.query";
import type { DbExecutor } from "../executor";
import { escapeLike } from "../query-helpers";

// Urutan hanya dari konstanta ini (tidak pernah dari input mentah), jadi aman dipasang sebagai SQL mentah.
const ORDER_BY: Record<PublicProductSort, string> = {
  newest: "p.created_at desc, p.id desc",
  price_asc: "cheapest.price asc, p.id asc",
  price_desc: "cheapest.price desc, p.id asc",
  name: "lower(p.name) asc, p.id asc",
};

// Syarat produk layak tayang: produk published, kategori published, dan ≥ 1 varian visible aktif
// (join lateral `cheapest` sekaligus memberi varian termurah; tanpa varian visible barisnya hilang).
const FROM_PUBLISHED = sql`
  from products p
  join categories c on c.id = p.category_id and c.status = 'published' and c.deleted_at is null
  join lateral (
    select v.price, v.compare_at_price from product_variants v
    where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null
    order by v.price asc, v.sort_order asc, v.sku asc
    limit 1
  ) cheapest on true`;

interface ListRow extends Record<string, unknown> {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  image_key: string | null;
  image_alt: string | null;
  price: string | number;
  compare_at_price: string | number | null;
  in_stock: boolean;
}

interface CountRow extends Record<string, unknown> {
  total: number;
}

interface DetailRow extends Record<string, unknown> {
  id: string;
  slug: string;
  name: string;
  description: string;
  materials: string | null;
  weight_grams: number;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  category_id: string;
  category_name: string;
  category_slug: string;
}

interface VariantRowRaw extends Record<string, unknown> {
  id: string;
  sku: string;
  price: string | number;
  compare_at_price: string | number | null;
  color_name: string | null;
  color_hex: string | null;
  stock: string | number;
}

interface ImageRowRaw extends Record<string, unknown> {
  object_key: string;
  alt_text: string | null;
  variant_id: string | null;
}

/** bigint dikembalikan driver pg sebagai string. */
const toNumber = (value: string | number): number => Number(value);

export class DrizzlePublicCatalogQuery implements PublicCatalogQuery {
  constructor(private readonly db: DbExecutor) {}

  async listProducts(query: PublicProductListQuery) {
    const filters: SQL[] = [];
    if (query.search) {
      filters.push(sql`and p.name ilike ${`%${escapeLike(query.search)}%`}`);
    }
    if (query.categorySlug) filters.push(sql`and c.slug = ${query.categorySlug}`);
    const where = sql`where p.status = 'published' and p.deleted_at is null ${sql.join(filters, sql` `)}`;

    const [rows, counted] = await Promise.all([
      this.db.execute<ListRow>(sql`
        select p.id, p.slug, p.name,
          c.id as category_id, c.name as category_name, c.slug as category_slug,
          img.object_key as image_key, img.alt_text as image_alt,
          cheapest.price as price, cheapest.compare_at_price as compare_at_price,
          exists (
            select 1 from product_variants v
            where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null
              and coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0) > 0
          ) as in_stock
        ${FROM_PUBLISHED}
        left join lateral (
          select i.object_key, i.alt_text from product_images i
          where i.product_id = p.id and i.deleted_at is null
          order by (i.variant_id is not null), i.sort_order, i.created_at, i.id
          limit 1
        ) img on true
        ${where}
        order by ${sql.raw(ORDER_BY[query.sort])}
        limit ${query.limit} offset ${(query.page - 1) * query.limit}`),
      this.db.execute<CountRow>(
        sql`select cast(count(*) as integer) as total ${FROM_PUBLISHED} ${where}`,
      ),
    ]);

    const items: PublicProductRow[] = rows.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: { id: row.category_id, name: row.category_name, slug: row.category_slug },
      imageKey: row.image_key,
      imageAlt: row.image_alt,
      price: toNumber(row.price),
      compareAtPrice: row.compare_at_price === null ? null : toNumber(row.compare_at_price),
      inStock: row.in_stock,
    }));
    return { items, total: counted.rows[0]?.total ?? 0 };
  }

  async getProductBySlug(slug: string): Promise<PublicProductDetailRow | null> {
    const found = await this.db.execute<DetailRow>(sql`
      select p.id, p.slug, p.name, p.description, p.materials, p.weight_grams,
        p.length_cm, p.width_cm, p.height_cm,
        c.id as category_id, c.name as category_name, c.slug as category_slug
      ${FROM_PUBLISHED}
      where p.slug = ${slug} and p.status = 'published' and p.deleted_at is null`);
    const product = found.rows[0];
    if (!product) return null;

    const [variants, images] = await Promise.all([
      this.db.execute<VariantRowRaw>(sql`
        select v.id, v.sku, v.price, v.compare_at_price,
          col.name as color_name, col.hex_code as color_hex,
          coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0) as stock
        from product_variants v
        left join colors col on col.id = v.color_id and col.deleted_at is null
        where v.product_id = ${product.id} and v.visibility = 'visible' and v.deleted_at is null
        order by v.sort_order, v.sku`),
      this.db.execute<ImageRowRaw>(sql`
        select object_key, alt_text, variant_id from product_images
        where product_id = ${product.id} and deleted_at is null
        order by sort_order, created_at, id`),
    ]);

    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      materials: product.materials,
      category: {
        id: product.category_id,
        name: product.category_name,
        slug: product.category_slug,
      },
      weightGrams: product.weight_grams,
      lengthCm: product.length_cm,
      widthCm: product.width_cm,
      heightCm: product.height_cm,
      variants: variants.rows.map(
        (row): PublicVariantRow => ({
          id: row.id,
          sku: row.sku,
          color:
            row.color_name !== null && row.color_hex !== null
              ? { name: row.color_name, hexCode: row.color_hex }
              : null,
          price: toNumber(row.price),
          compareAtPrice: row.compare_at_price === null ? null : toNumber(row.compare_at_price),
          stock: toNumber(row.stock),
        }),
      ),
      images: images.rows.map(
        (row): PublicImageRow => ({
          objectKey: row.object_key,
          altText: row.alt_text,
          variantId: row.variant_id,
        }),
      ),
    };
  }
}
