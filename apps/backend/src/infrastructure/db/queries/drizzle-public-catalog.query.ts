import { type SQL, sql } from "drizzle-orm";
import type {
  PublicCatalogQuery,
  PublicCollectionRow,
  PublicDimensionRow,
  PublicImageRow,
  PublicProductDetailRow,
  PublicProductListQuery,
  PublicProductLookup,
  PublicProductRow,
  PublicProductSort,
  PublicRoomTypeRow,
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
  name_desc: "lower(p.name) desc, p.id asc",
};

// Syarat produk layak tayang: produk published, kategori published, room type aktif, dan ≥ 1 varian
// visible aktif (join lateral `cheapest` sekaligus memberi varian termurah; tanpa varian visible
// barisnya hilang).
const FROM_PUBLISHED = sql`
  from products p
  join categories c on c.id = p.category_id and c.status = 'published' and c.deleted_at is null
  join room_types r on r.id = c.room_type_id and r.deleted_at is null
  join lateral (
    select v.price, v.compare_at_price, v.discount_percent from product_variants v
    where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null
    order by v.price asc, v.sort_order asc, v.sku asc
    limit 1
  ) cheapest on true`;

const STOCK_OF_VARIANT = sql`coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0)`;

/** Collection published yang memuat varian visible produk `p`. */
const inPublishedCollection = (extra: SQL) => sql`exists (
  select 1 from collection_items ci
  join collections col on col.id = ci.collection_id and col.status = 'published' and col.deleted_at is null
  join product_variants v on v.id = ci.variant_id and v.visibility = 'visible' and v.deleted_at is null
  where ci.deleted_at is null and v.product_id = p.id ${extra})`;

interface ListRow extends Record<string, unknown> {
  id: string;
  slug: string;
  base_sku: string;
  name: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  image_key: string | null;
  image_alt: string | null;
  price: string | number;
  compare_at_price: string | number | null;
  discount_percent: number | null;
  stock: string | number;
}

interface CountRow extends Record<string, unknown> {
  total: number;
}

interface DetailRow extends Record<string, unknown> {
  id: string;
  slug: string;
  base_sku: string;
  name: string;
  description: string;
  materials: string | null;
  weight_grams: number;
  depth_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  product_dim_key: string | null;
  box_width_cm: number | null;
  box_depth_cm: number | null;
  box_height_cm: number | null;
  box_weight_grams: number | null;
  box_dim_key: string | null;
  category_id: string;
  category_name: string;
  category_slug: string;
}

interface VariantRowRaw extends Record<string, unknown> {
  id: string;
  sku: string;
  price: string | number;
  compare_at_price: string | number | null;
  discount_percent: number | null;
  color_id: string | null;
  color_name: string | null;
  color_hex: string | null;
  swatch_key: string | null;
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

  private async selectRows(
    where: SQL,
    order: string,
    limit: number,
    offset: number,
  ): Promise<PublicProductRow[]> {
    const rows = await this.db.execute<ListRow>(sql`
      select p.id, p.slug, p.base_sku, p.name,
        c.id as category_id, c.name as category_name, c.slug as category_slug,
        img.object_key as image_key, img.alt_text as image_alt,
        cheapest.price as price, cheapest.compare_at_price as compare_at_price,
        cheapest.discount_percent as discount_percent,
        coalesce((
          select sum(m.quantity) from stock_movements m
          join product_variants v on v.id = m.variant_id
          where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null
        ), 0) as stock
      ${FROM_PUBLISHED}
      left join lateral (
        select i.object_key, i.alt_text from product_images i
        where i.product_id = p.id and i.deleted_at is null
        order by (i.variant_id is not null), i.sort_order, i.created_at, i.id
        limit 1
      ) img on true
      ${where}
      order by ${sql.raw(order)}
      limit ${limit} offset ${offset}`);
    return rows.rows.map((row) => {
      // Stok per varian bisa negatif secara teori; yang dilaporkan ke publik tidak pernah < 0.
      const stock = Math.max(0, toNumber(row.stock));
      return {
        id: row.id,
        slug: row.slug,
        baseSku: row.base_sku,
        name: row.name,
        category: { id: row.category_id, name: row.category_name, slug: row.category_slug },
        imageKey: row.image_key,
        imageAlt: row.image_alt,
        price: toNumber(row.price),
        compareAtPrice: row.compare_at_price === null ? null : toNumber(row.compare_at_price),
        discountPercent: row.discount_percent ?? 0,
        stock,
        inStock: stock > 0,
      };
    });
  }

  async listProducts(query: PublicProductListQuery) {
    const filters: SQL[] = [];
    if (query.search) {
      filters.push(sql`and p.name ilike ${`%${escapeLike(query.search)}%`}`);
    }
    if (query.roomSlug) filters.push(sql`and r.slug = ${query.roomSlug}`);
    if (query.categorySlug) filters.push(sql`and c.slug = ${query.categorySlug}`);
    if (query.collectionSlug) {
      filters.push(sql`and ${inPublishedCollection(sql`and col.slug = ${query.collectionSlug}`)}`);
    }
    if (query.colorId) {
      filters.push(sql`and exists (
        select 1 from product_variants v
        where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null
          and v.color_id = ${query.colorId})`);
    }
    if (query.minPrice !== undefined) filters.push(sql`and cheapest.price >= ${query.minPrice}`);
    if (query.maxPrice !== undefined) filters.push(sql`and cheapest.price <= ${query.maxPrice}`);
    const where = sql`where p.status = 'published' and p.deleted_at is null ${sql.join(filters, sql` `)}`;

    const [items, counted] = await Promise.all([
      this.selectRows(where, ORDER_BY[query.sort], query.limit, (query.page - 1) * query.limit),
      this.db.execute<CountRow>(
        sql`select cast(count(*) as integer) as total ${FROM_PUBLISHED} ${where}`,
      ),
    ]);
    return { items, total: counted.rows[0]?.total ?? 0 };
  }

  async listProductsByIds(ids: string[]): Promise<PublicProductRow[]> {
    if (ids.length === 0) return [];
    return this.selectRows(
      sql`where p.status = 'published' and p.deleted_at is null
        and p.id in (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      ORDER_BY.name,
      ids.length,
      0,
    );
  }

  async listRelatedProducts(productId: string, limit: number): Promise<PublicProductRow[]> {
    const base = sql`where p.status = 'published' and p.deleted_at is null and p.id <> ${productId}`;
    const fromCollection = await this.selectRows(
      sql`${base} and exists (
        select 1 from collection_items mine
        join product_variants mv on mv.id = mine.variant_id and mv.deleted_at is null
        where mine.deleted_at is null and mv.product_id = ${productId}
          and ${inPublishedCollection(sql`and ci.collection_id = mine.collection_id`)})`,
      ORDER_BY.name,
      limit,
      0,
    );
    const remaining = limit - fromCollection.length;
    if (remaining <= 0) return fromCollection;
    const exclude = fromCollection.map((row) => sql`${row.id}`);
    const fromCategory = await this.selectRows(
      sql`${base} and p.category_id = (select category_id from products where id = ${productId})
        ${exclude.length > 0 ? sql`and p.id not in (${sql.join(exclude, sql`, `)})` : sql``}`,
      ORDER_BY.name,
      remaining,
      0,
    );
    return [...fromCollection, ...fromCategory];
  }

  async getProduct(lookup: PublicProductLookup): Promise<PublicProductDetailRow | null> {
    const column = { baseSku: sql`p.base_sku`, slug: sql`p.slug`, id: sql`p.id` }[lookup.by];
    const found = await this.db.execute<DetailRow>(sql`
      select p.id, p.slug, p.base_sku, p.name, p.description, p.materials, p.weight_grams,
        p.depth_cm, p.width_cm, p.height_cm,
        p.box_width_cm, p.box_depth_cm, p.box_height_cm, p.box_weight_grams,
        pdm.object_key as product_dim_key, bdm.object_key as box_dim_key,
        c.id as category_id, c.name as category_name, c.slug as category_slug
      ${FROM_PUBLISHED}
      left join media pdm on pdm.id = p.product_dimension_media_id and pdm.deleted_at is null
      left join media bdm on bdm.id = p.box_dimension_media_id and bdm.deleted_at is null
      where ${column} = ${lookup.value} and p.status = 'published' and p.deleted_at is null`);
    const product = found.rows[0];
    if (!product) return null;

    const [variants, images, care, showcase] = await Promise.all([
      this.db.execute<VariantRowRaw>(sql`
        select v.id, v.sku, v.price, v.compare_at_price, v.discount_percent,
          col.id as color_id, col.name as color_name, col.hex_code as color_hex,
          sw.object_key as swatch_key, ${STOCK_OF_VARIANT} as stock
        from product_variants v
        left join colors col on col.id = v.color_id and col.deleted_at is null
        left join media sw on sw.id = col.swatch_media_id and sw.deleted_at is null
        where v.product_id = ${product.id} and v.visibility = 'visible' and v.deleted_at is null
        order by v.sort_order, v.sku`),
      this.db.execute<ImageRowRaw>(sql`
        select object_key, alt_text, variant_id from product_images
        where product_id = ${product.id} and deleted_at is null
        order by sort_order, created_at, id`),
      this.db.execute<{ instruction: string } & Record<string, unknown>>(sql`
        select ci.instruction from product_care_instructions pci
        join care_instructions ci on ci.id = pci.care_instruction_id and ci.deleted_at is null
        where pci.product_id = ${product.id} and pci.deleted_at is null
        order by ci.sort_order, ci.instruction`),
      this.db.execute<{ object_key: string } & Record<string, unknown>>(sql`
        select m.object_key from product_media pm
        join media m on m.id = pm.media_id and m.deleted_at is null and m.status = 'ready'
        where pm.product_id = ${product.id} and pm.deleted_at is null
        order by pm.sort_order, pm.created_at, pm.id`),
    ]);

    const productDimension: PublicDimensionRow = {
      width: product.width_cm,
      depth: product.depth_cm,
      height: product.height_cm,
      weight: product.weight_grams,
      imageKey: product.product_dim_key,
    };
    const boxDimension: PublicDimensionRow = {
      width: product.box_width_cm,
      depth: product.box_depth_cm,
      height: product.box_height_cm,
      weight: product.box_weight_grams,
      imageKey: product.box_dim_key,
    };
    return {
      id: product.id,
      slug: product.slug,
      baseSku: product.base_sku,
      name: product.name,
      description: product.description,
      materials: product.materials,
      category: {
        id: product.category_id,
        name: product.category_name,
        slug: product.category_slug,
      },
      productDimension,
      boxDimension,
      careInstructions: care.rows.map((row) => row.instruction),
      showcaseKeys: showcase.rows.map((row) => row.object_key),
      variants: variants.rows.map(
        (row): PublicVariantRow => ({
          id: row.id,
          sku: row.sku,
          color:
            row.color_id !== null && row.color_name !== null && row.color_hex !== null
              ? {
                  id: row.color_id,
                  name: row.color_name,
                  hexCode: row.color_hex,
                  swatchKey: row.swatch_key,
                }
              : null,
          price: toNumber(row.price),
          compareAtPrice: row.compare_at_price === null ? null : toNumber(row.compare_at_price),
          discountPercent: row.discount_percent ?? 0,
          stock: Math.max(0, toNumber(row.stock)),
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

  async countProductsByCategory(): Promise<{ slug: string; count: number }[]> {
    // Syarat tayang sama dengan FROM_PUBLISHED supaya angkanya sama dengan `total` dari daftar produk.
    const rows = await this.db.execute<
      { slug: string; total: number } & Record<string, unknown>
    >(sql`
      select c.slug, cast(count(p.id) as integer) as total
      from categories c
      join room_types r on r.id = c.room_type_id and r.deleted_at is null
      left join products p on p.category_id = c.id and p.status = 'published' and p.deleted_at is null
        and exists (
          select 1 from product_variants v
          where v.product_id = p.id and v.visibility = 'visible' and v.deleted_at is null)
      where c.status = 'published' and c.deleted_at is null
      group by c.id, c.slug
      order by c.slug, c.id`);
    return rows.rows.map((row) => ({ slug: row.slug, count: row.total }));
  }

  async listRoomTypes(query: { roomSlug?: string; page: number; limit: number }) {
    const where = sql`where r.deleted_at is null ${query.roomSlug ? sql`and r.slug = ${query.roomSlug}` : sql``}`;
    const [rooms, counted] = await Promise.all([
      this.db.execute<{ id: string; name: string; slug: string } & Record<string, unknown>>(sql`
        select r.id, r.name, r.slug from room_types r ${where}
        order by r.sort_order, lower(r.name), r.id
        limit ${query.limit} offset ${(query.page - 1) * query.limit}`),
      this.db.execute<CountRow>(
        sql`select cast(count(*) as integer) as total from room_types r ${where}`,
      ),
    ]);
    const ids = rooms.rows.map((row) => sql`${row.id}`);
    const categories =
      ids.length === 0
        ? []
        : (
            await this.db.execute<
              { id: string; name: string; slug: string; room_type_id: string } & Record<
                string,
                unknown
              >
            >(sql`
              select c.id, c.name, c.slug, c.room_type_id from categories c
              where c.status = 'published' and c.deleted_at is null
                and c.room_type_id in (${sql.join(ids, sql`, `)})
              order by c.sort_order, lower(c.name), c.id`)
          ).rows;
    const items: PublicRoomTypeRow[] = rooms.rows.map((room) => ({
      id: room.id,
      name: room.name,
      slug: room.slug,
      categories: categories
        .filter((category) => category.room_type_id === room.id)
        .map((category) => ({ id: category.id, name: category.name, slug: category.slug })),
    }));
    return { items, total: counted.rows[0]?.total ?? 0 };
  }

  async listCollections(query: { page: number; limit: number }) {
    const where = sql`where col.status = 'published' and col.deleted_at is null`;
    const [rows, counted] = await Promise.all([
      this.db.execute<
        {
          id: string;
          name: string;
          slug: string;
          cover_key: string | null;
          banner_key: string | null;
        } & Record<string, unknown>
      >(sql`
        select col.id, col.name, col.slug, cover.object_key as cover_key, banner.object_key as banner_key
        from collections col
        left join media cover on cover.id = col.cover_media_id and cover.deleted_at is null
        left join media banner on banner.id = col.banner_media_id and banner.deleted_at is null
        ${where}
        order by lower(col.name), col.id
        limit ${query.limit} offset ${(query.page - 1) * query.limit}`),
      this.db.execute<CountRow>(
        sql`select cast(count(*) as integer) as total from collections col ${where}`,
      ),
    ]);
    const ids = rows.rows.map((row) => sql`${row.id}`);
    const stats =
      ids.length === 0
        ? []
        : (
            await this.db.execute<
              { collection_id: string; total_products: number; sold_out: boolean } & Record<
                string,
                unknown
              >
            >(sql`
              select ci.collection_id,
                cast(count(distinct p.id) as integer) as total_products,
                bool_or(${STOCK_OF_VARIANT} <= 0) as sold_out
              from collection_items ci
              join product_variants v on v.id = ci.variant_id and v.visibility = 'visible' and v.deleted_at is null
              join products p on p.id = v.product_id and p.status = 'published' and p.deleted_at is null
              join categories c on c.id = p.category_id and c.status = 'published' and c.deleted_at is null
              join room_types r on r.id = c.room_type_id and r.deleted_at is null
              where ci.deleted_at is null and ci.collection_id in (${sql.join(ids, sql`, `)})
              group by ci.collection_id`)
          ).rows;
    const items: PublicCollectionRow[] = rows.rows.map((row) => {
      const stat = stats.find((s) => s.collection_id === row.id);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        coverKey: row.cover_key,
        bannerKey: row.banner_key,
        totalProducts: stat?.total_products ?? 0,
        hasSoldOutProduct: stat?.sold_out ?? false,
      };
    });
    return { items, total: counted.rows[0]?.total ?? 0 };
  }
}
