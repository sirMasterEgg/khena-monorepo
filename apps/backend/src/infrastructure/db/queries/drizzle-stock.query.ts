import type { StockActivitySource, StockMovementReason, StockReorderStatus } from "@khena/shared";
import { sql } from "drizzle-orm";
import type {
  StockActivityRow,
  StockQuery,
  StockReorderRow,
  StockVariantStatusRow,
} from "../../../application/ports/stock.query";
import { offsetOf, type PageQuery, type Paginated } from "../../../domain/shared/pagination";
import type { DbExecutor } from "../executor";

// Stok per varian aktif (varian tanpa baris ledger = 0). Dipakai stats dan reorder list supaya
// angka keduanya konsisten.
const PER_VARIANT = sql`
  per_variant as (
    select v.id, v.sku, v.capital_price, p.id as product_id, p.name as product_name,
      p.min_stock_alert,
      cast(coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0) as bigint) as qty
    from product_variants v
    join products p on p.id = v.product_id and p.deleted_at is null
    where v.deleted_at is null
  )`;

interface StatsRow extends Record<string, unknown> {
  total_sku: string | number;
  total_inventory: string | number;
  out_of_stock: string | number;
  running_low: string | number;
  stock_value: string | number;
}
interface CountRow extends Record<string, unknown> {
  total: string | number;
}
interface ActivityRaw extends Record<string, unknown> {
  id: string;
  reason: StockMovementReason;
  note: string | null;
  quantity: number;
  created_by: string;
  created_at: Date;
  sku: string;
  product_name: string;
}
interface ReorderRaw extends Record<string, unknown> {
  id: string;
  sku: string;
  product_name: string;
  image_key: string | null;
  min_alert: number;
  qty: string | number;
  status: StockReorderStatus;
}
interface StatusRaw extends Record<string, unknown> {
  id: string;
  sku: string;
  product_name: string;
  color_name: string | null;
  qty: string | number;
}

export class DrizzleStockQuery implements StockQuery {
  constructor(private readonly db: DbExecutor) {}

  async stats() {
    const [aggregate, updates] = await Promise.all([
      this.db.execute<StatsRow>(sql`
        with ${PER_VARIANT}
        select count(*) as total_sku,
          coalesce(sum(qty), 0) as total_inventory,
          count(*) filter (where qty <= 0) as out_of_stock,
          count(*) filter (where qty > 0 and qty <= min_stock_alert) as running_low,
          coalesce(sum(qty * capital_price) filter (where qty > 0), 0) as stock_value
        from per_variant`),
      // "Hari ini" mengikuti zona Asia/Jakarta (00 §9), bukan zona server.
      this.db.execute<CountRow>(sql`
        select count(*) as total from stock_movements
        where (created_at at time zone 'Asia/Jakarta')::date = (now() at time zone 'Asia/Jakarta')::date`),
    ]);
    const row = aggregate.rows[0];
    return {
      totalSku: Number(row?.total_sku ?? 0),
      totalInventory: Number(row?.total_inventory ?? 0),
      totalOutOfStock: Number(row?.out_of_stock ?? 0),
      totalRunningLow: Number(row?.running_low ?? 0),
      totalUpdatesToday: Number(updates.rows[0]?.total ?? 0),
      stockValue: Number(row?.stock_value ?? 0),
    };
  }

  async listActivity(
    query: PageQuery & { source?: StockActivitySource },
  ): Promise<Paginated<StockActivityRow>> {
    const filter =
      query.source === "ADJUSTMENT"
        ? sql`where m.reason = 'adjustment'`
        : query.source === "SYSTEM"
          ? sql`where m.reason <> 'adjustment'`
          : sql``;
    const [rows, counted] = await Promise.all([
      this.db.execute<ActivityRaw>(sql`
        select m.id, m.reason, m.note, m.quantity, m.created_by, m.created_at,
          v.sku, p.name as product_name
        from stock_movements m
        join product_variants v on v.id = m.variant_id
        join products p on p.id = v.product_id
        ${filter}
        order by m.created_at desc, m.id desc
        limit ${query.limit} offset ${offsetOf(query)}`),
      this.db.execute<CountRow>(sql`select count(*) as total from stock_movements m ${filter}`),
    ]);
    return {
      items: rows.rows.map((row) => ({
        id: row.id,
        reason: row.reason,
        note: row.note,
        quantity: row.quantity,
        createdBy: row.created_by,
        createdAt: new Date(row.created_at),
        sku: row.sku,
        productName: row.product_name,
      })),
      total: Number(counted.rows[0]?.total ?? 0),
      page: query.page,
      limit: query.limit,
    };
  }

  async listReorder(
    query: PageQuery & { status?: StockReorderStatus },
  ): Promise<Paginated<StockReorderRow>> {
    const statusFilter =
      query.status === "OUT_OF_STOCK"
        ? sql`qty <= 0`
        : query.status === "RUNNING_LOW"
          ? sql`qty > 0 and qty <= min_stock_alert`
          : sql`qty <= min_stock_alert or qty <= 0`;
    const [rows, counted] = await Promise.all([
      this.db.execute<ReorderRaw>(sql`
        with ${PER_VARIANT}
        select pv.id, pv.sku, pv.product_name, pv.min_stock_alert as min_alert, pv.qty,
          case when pv.qty <= 0 then 'OUT_OF_STOCK' else 'RUNNING_LOW' end as status,
          (select i.object_key from product_images i
            where i.product_id = pv.product_id and i.deleted_at is null
              and (i.variant_id = pv.id or i.variant_id is null)
            order by (i.variant_id is null), i.sort_order, i.created_at, i.id limit 1) as image_key
        from per_variant pv
        where ${statusFilter}
        order by pv.qty asc, pv.sku asc
        limit ${query.limit} offset ${offsetOf(query)}`),
      this.db.execute<CountRow>(sql`
        with ${PER_VARIANT}
        select count(*) as total from per_variant where ${statusFilter}`),
    ]);
    return {
      items: rows.rows.map((row) => ({
        variantId: row.id,
        sku: row.sku,
        productName: row.product_name,
        imageKey: row.image_key,
        minAlert: row.min_alert,
        stock: Number(row.qty),
        status: row.status,
      })),
      total: Number(counted.rows[0]?.total ?? 0),
      page: query.page,
      limit: query.limit,
    };
  }

  async findVariantStatusBySku(sku: string): Promise<StockVariantStatusRow | null> {
    const found = await this.db.execute<StatusRaw>(sql`
      select v.id, v.sku, p.name as product_name, c.name as color_name,
        cast(coalesce((select sum(m.quantity) from stock_movements m where m.variant_id = v.id), 0) as bigint) as qty
      from product_variants v
      join products p on p.id = v.product_id and p.deleted_at is null
      left join colors c on c.id = v.color_id
      where v.sku = ${sku} and v.deleted_at is null`);
    const row = found.rows[0];
    return row
      ? {
          id: row.id,
          sku: row.sku,
          productName: row.product_name,
          colorName: row.color_name,
          stock: Number(row.qty),
        }
      : null;
  }
}
