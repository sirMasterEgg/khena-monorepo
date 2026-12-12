import type { NewStockMovement } from "../../domain/catalog/stock.repository";
import { stockNotification } from "../../domain/notification/notification";
import { detectStockAlerts } from "../../domain/notification/stock-alert";
import type { IdGenerator } from "../ports/id-generator.port";
import type { Repositories } from "../ports/unit-of-work.port";
import type { ActionContext } from "../shared/action-context";

/**
 * SATU-SATUNYA jalur menulis ledger stok dari application: mencatat mutasi + notifikasi stok.
 * Dipanggil di dalam `uow.run` supaya notifikasi ikut transaksi mutasinya.
 */
export async function appendStockMovements(
  repos: Repositories,
  entries: NewStockMovement[],
  ctx: Pick<ActionContext, "actor">,
  ids: IdGenerator,
): Promise<void> {
  const variantIds = [...new Set(entries.map((entry) => entry.variantId))];
  const before = await repos.stock.balances(variantIds);
  await repos.stock.append(entries, ctx.actor);
  const after = await repos.stock.balances(variantIds);
  const info = await repos.stock.alertInfo(variantIds);
  for (const alert of detectStockAlerts(variantIds, before, after, info)) {
    await repos.notifications.create(stockNotification(ids.next(), alert), ctx.actor);
  }
}
