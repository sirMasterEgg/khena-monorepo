import { sql } from "drizzle-orm";
import type {
  OrderCatalogQuery,
  VariantSearchRow,
} from "../../../application/ports/order-catalog.query";
import type { DbExecutor } from "../executor";
import { escapeLike } from "../query-helpers";

interface SearchRaw extends Record<string, unknown> {
  id: string;
  sku: string;
  product_name: string;
  color_name: string | null;
  price: string | number;
  qty: string | number;
  image_key: string | null;
}
interface WeightRaw extends Record<string, unknown> {
  variant_id: string;
  weight: string | number;
}
interface ImageRaw extends Record<string, unknown> {
  variant_id: string;
  image_key: string;
}

export class DrizzleOrderCatalogQuery implements OrderCatalogQuery {
  constructor(private readonly db: DbExecutor) {}

  async searchVariants(search: string | undefined, limit: number): Promise<VariantSearchRow[]> {
    const pattern = search?.trim() ? `%${escapeLike(search.trim())}%` : null;
    const filter = pattern ? sql`and (v.sku ilike ${pattern} or p.name ilike ${pattern})` : sql``;
    const result = await this.db.execute<SearchRaw>(sql`
      select v.id, v.sku, p.name as product_name, c.name as color_name, v.price,
        cast(coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0) as bigint) as qty,
        (select i.object_key from product_images i
          where i.product_id = p.id and i.deleted_at is null
            and (i.variant_id = v.id or i.variant_id is null)
          order by (i.variant_id is null), i.sort_order, i.created_at, i.id limit 1) as image_key
      from product_variants v
      join products p on p.id = v.product_id and p.deleted_at is null and p.status = 'published'
      join categories cat on cat.id = p.category_id and cat.deleted_at is null
      left join colors c on c.id = v.color_id
      where v.deleted_at is null and v.visibility = 'visible' ${filter}
      order by p.name asc, v.sku asc
      limit ${limit}`);
    return result.rows.map((row) => ({
      variantId: row.id,
      sku: row.sku,
      productName: row.product_name,
      colorName: row.color_name,
      price: Number(row.price),
      stock: Number(row.qty),
      imageKey: row.image_key,
    }));
  }

  async weights(variantIds: string[]): Promise<Map<string, number>> {
    if (variantIds.length === 0) return new Map();
    const result = await this.db.execute<WeightRaw>(sql`
      select v.id as variant_id, coalesce(p.box_weight_grams, p.weight_grams) as weight
      from product_variants v
      join products p on p.id = v.product_id
      where v.id in (${sql.join(
        variantIds.map((id) => sql`${id}`),
        sql`, `,
      )})`);
    return new Map(result.rows.map((row) => [row.variant_id, Number(row.weight)]));
  }

  async imageKeys(variantIds: string[]): Promise<Map<string, string>> {
    if (variantIds.length === 0) return new Map();
    const result = await this.db.execute<ImageRaw>(sql`
      select v.id as variant_id,
        (select i.object_key from product_images i
          where i.product_id = v.product_id and i.deleted_at is null
            and (i.variant_id = v.id or i.variant_id is null)
          order by (i.variant_id is null), i.sort_order, i.created_at, i.id limit 1) as image_key
      from product_variants v
      where v.id in (${sql.join(
        variantIds.map((id) => sql`${id}`),
        sql`, `,
      )})`);
    const map = new Map<string, string>();
    for (const row of result.rows) {
      if (row.image_key) map.set(row.variant_id, row.image_key);
    }
    return map;
  }
}
