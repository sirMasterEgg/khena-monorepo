import type { AdminOrderDetailDto } from "@khena/shared";
import type { OrderWithItems } from "../../domain/order/order";
import type { FileStorage } from "../ports/file-storage.port";
import type { OrderCatalogQuery } from "../ports/order-catalog.query";
import { toAdminOrderDetailDto } from "./order.mappers";

export interface AdminOrderDetailDeps {
  catalog: OrderCatalogQuery;
  storage: FileStorage;
}

/** Detail order untuk admin, dilengkapi URL gambar tiap varian. */
export async function buildAdminOrderDetail(
  deps: AdminOrderDetailDeps,
  order: OrderWithItems,
): Promise<AdminOrderDetailDto> {
  const keys = await deps.catalog.imageKeys(order.items.map((item) => item.variantId));
  const urls = new Map(
    [...keys].map(([variantId, key]) => [variantId, deps.storage.publicUrl(key)]),
  );
  return toAdminOrderDetailDto(order, urls);
}
