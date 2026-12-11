import type {
  StockAdjustmentResultDto,
  StockAdjustmentType,
  StockBulkAdjustmentResultDto,
  StockBulkAdjustmentRowDto,
} from "@khena/shared";
import {
  assertSufficientStock,
  assertValidAdjustment,
  MAX_ADJUSTMENT,
} from "../../domain/catalog/stock";
import { BusinessRuleError, DomainError, NotFoundError } from "../../domain/shared/errors";
import type { CsvCodec } from "../ports/csv-codec.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories, UnitOfWork } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";
import { appendStockMovements } from "./stock-movements";

export const BULK_CSV_COLUMNS = ["sku", "adjustment_type", "quantity", "reason"] as const;
export const MAX_REASON_LENGTH = 500;

export interface AdjustStockBySkuInput {
  sku: string;
  adjustmentType: StockAdjustmentType;
  quantity: number;
  reason?: string;
}

/**
 * Satu penyesuaian di dalam transaksi yang sudah berjalan: kunci varian dulu supaya dua penyesuaian
 * bersamaan untuk SKU yang sama berjalan berurutan (lama tidak mengunci), baru baca saldo.
 */
async function applyAdjustmentBySku(
  repos: Repositories,
  ids: IdGenerator,
  input: AdjustStockBySkuInput,
  ctx: ActionContext,
): Promise<StockAdjustmentResultDto> {
  // Arah ditentukan adjustmentType, jadi jumlah yang diminta wajib positif.
  if (input.quantity <= 0) throw new BusinessRuleError("invalid quantity");
  const delta = input.adjustmentType === "increase" ? input.quantity : -input.quantity;
  assertValidAdjustment(delta);
  const reason = input.reason?.trim() || null;
  if (reason && reason.length > MAX_REASON_LENGTH) throw new BusinessRuleError("invalid reason");

  const [found] = await repos.variants.findBySkus([input.sku]);
  if (!found) throw new NotFoundError("product variant not found");
  const [variant] = await repos.variants.lockForUpdate([found.id]);
  if (!variant) throw new NotFoundError("product variant not found");
  const before = (await repos.stock.balances([variant.id])).get(variant.id) ?? 0;
  assertSufficientStock(variant.sku, before, delta);

  const id = ids.next();
  await appendStockMovements(
    repos,
    [
      {
        id,
        variantId: variant.id,
        quantity: delta,
        reason: "adjustment",
        referenceId: null,
        note: reason,
      },
    ],
    ctx,
    ids,
  );
  return {
    id,
    sku: variant.sku,
    adjustmentType: input.adjustmentType,
    quantity: input.quantity,
    stockBefore: before,
    stockAfter: before + delta,
    reason,
  };
}

export class AdjustStockBySkuUseCase
  implements UseCase<AdjustStockBySkuInput, StockAdjustmentResultDto>
{
  readonly name = "catalog.stock.adjust_by_sku";

  constructor(private readonly deps: { ids: IdGenerator; uow: UnitOfWork }) {}

  execute(input: AdjustStockBySkuInput, ctx: ActionContext) {
    return this.deps.uow.run((repos) => applyAdjustmentBySku(repos, this.deps.ids, input, ctx));
  }
}

interface ParsedRow {
  row: number;
  sku: string;
  adjustmentType: StockAdjustmentType;
  quantity: number;
  reason: string | undefined;
}

export class BulkAdjustStockUseCase implements UseCase<string, StockBulkAdjustmentResultDto> {
  readonly name = "catalog.stock.bulk_adjust";

  constructor(private readonly deps: { ids: IdGenerator; uow: UnitOfWork; csv: CsvCodec }) {}

  async execute(csvText: string, ctx: ActionContext): Promise<StockBulkAdjustmentResultDto> {
    let records: Record<string, string>[];
    try {
      records = this.deps.csv.parse(csvText);
    } catch {
      throw new BusinessRuleError("invalid csv");
    }
    const first = records[0];
    if (!first) throw new BusinessRuleError("csv is empty");
    const missing = BULK_CSV_COLUMNS.filter((column) => !(column in first));
    if (missing.length > 0) {
      throw new BusinessRuleError(`csv is missing columns: ${missing.join(", ")}`);
    }

    const results: StockBulkAdjustmentRowDto[] = [];
    const valid: ParsedRow[] = [];
    records.forEach((record, index) => {
      const row = index + 1;
      const sku = (record.sku ?? "").trim();
      const type = (record.adjustment_type ?? "").trim().toLowerCase();
      const quantity = Number((record.quantity ?? "").trim());
      if (!sku) {
        results.push({ row, sku, status: "failed", error: "sku is required" });
      } else if (type !== "in" && type !== "out") {
        results.push({ row, sku, status: "failed", error: "adjustment_type must be in or out" });
      } else if (!Number.isInteger(quantity) || quantity <= 0) {
        results.push({
          row,
          sku,
          status: "failed",
          error: "quantity must be an integer greater than 0",
        });
      } else if (quantity > MAX_ADJUSTMENT) {
        results.push({ row, sku, status: "failed", error: "invalid quantity" });
      } else {
        valid.push({
          row,
          sku,
          adjustmentType: type === "in" ? "increase" : "decrease",
          quantity,
          reason: (record.reason ?? "").trim() || undefined,
        });
      }
    });

    // Satu transaksi per baris: baris gagal tidak membatalkan baris lain, dan kunci varian
    // tidak ditahan sepanjang file.
    for (const parsed of valid) {
      try {
        await this.deps.uow.run((repos) =>
          applyAdjustmentBySku(
            repos,
            this.deps.ids,
            {
              sku: parsed.sku,
              adjustmentType: parsed.adjustmentType,
              quantity: parsed.quantity,
              reason: parsed.reason,
            },
            ctx,
          ),
        );
        results.push({ row: parsed.row, sku: parsed.sku, status: "success" });
      } catch (err) {
        if (!(err instanceof DomainError)) throw err;
        const error = err instanceof NotFoundError ? "sku not found" : err.message;
        results.push({ row: parsed.row, sku: parsed.sku, status: "failed", error });
      }
    }

    results.sort((a, b) => a.row - b.row);
    const successCount = results.filter((r) => r.status === "success").length;
    return {
      total: records.length,
      successCount,
      failedCount: results.length - successCount,
      results,
    };
  }
}

export class BulkAdjustExampleUseCase implements UseCase<undefined, string> {
  readonly name = "catalog.stock.bulk_example";

  constructor(private readonly deps: { csv: CsvCodec }) {}

  async execute(): Promise<string> {
    return this.deps.csv.stringify(
      [
        { sku: "CHR-001-BLK", adjustment_type: "in", quantity: 10, reason: "Stock correction" },
        { sku: "CHR-001-WHT", adjustment_type: "out", quantity: 2, reason: "Damaged item" },
      ],
      BULK_CSV_COLUMNS,
    );
  }
}
