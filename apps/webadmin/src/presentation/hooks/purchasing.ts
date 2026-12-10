import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  PurchaseOrderListQuery,
  SupplierListQuery,
} from "../../application/ports/purchasing-repository.port";
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  createPurchaseOrderDraft,
  createSupplier,
  deletePurchaseOrder,
  deleteSupplier,
  getPurchaseOrder,
  getPurchaseOrderStats,
  getSupplier,
  listPurchaseOrders,
  listSuppliers,
  type PurchaseOrderFormValues,
  promotePurchaseOrder,
  receivePurchaseOrder,
  type SupplierFormValues,
  savePurchaseOrder,
  updateSupplier,
} from "../../application/purchasing/purchasing.use-cases";
import { container } from "../../container";

// ---------- Supplier ----------

export function useSuppliers(query: SupplierListQuery, enabled = true) {
  return useQuery({
    queryKey: ["suppliers", "list", query],
    queryFn: () => listSuppliers(container.suppliers, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSupplier(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["suppliers", "detail", id ?? ""],
    queryFn: () => getSupplier(container.suppliers, id as string),
    enabled: enabled && Boolean(id),
  });
}

/** Perubahan supplier memengaruhi hitungan "Suppliers" di stats PO. */
function useInvalidateSuppliers() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["suppliers"] });
    qc.invalidateQueries({ queryKey: ["purchase-orders", "stats"] });
  };
}

export function useSaveSupplier() {
  const invalidate = useInvalidateSuppliers();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: SupplierFormValues }) =>
      id
        ? updateSupplier(container.suppliers, id, values)
        : createSupplier(container.suppliers, values),
    meta: { action: "purchasing.supplier.save" },
    onSuccess: invalidate,
  });
}

export function useDeleteSupplier() {
  const invalidate = useInvalidateSuppliers();
  return useMutation({
    mutationFn: (id: string) => deleteSupplier(container.suppliers, id),
    meta: { action: "purchasing.supplier.delete" },
    onSuccess: invalidate,
  });
}

// ---------- Purchase order ----------

export function usePurchaseOrders(query: PurchaseOrderListQuery) {
  return useQuery({
    queryKey: ["purchase-orders", "list", query],
    queryFn: () => listPurchaseOrders(container.purchaseOrders, query),
    placeholderData: keepPreviousData,
  });
}

export function usePurchaseOrderStats() {
  return useQuery({
    queryKey: ["purchase-orders", "stats"],
    queryFn: () => getPurchaseOrderStats(container.purchaseOrders),
  });
}

export function usePurchaseOrder(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["purchase-orders", "detail", id ?? ""],
    queryFn: () => getPurchaseOrder(container.purchaseOrders, id as string),
    enabled: enabled && Boolean(id),
  });
}

/** Penerimaan PO menambah stok, jadi data stok dan produk ikut dimuat ulang. */
function useInvalidatePurchaseOrders() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["purchase-orders"] });
    qc.invalidateQueries({ queryKey: ["stocks"] });
    qc.invalidateQueries({ queryKey: ["products"] });
  };
}

export function useCreatePurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: (v: PurchaseOrderFormValues) => createPurchaseOrder(container.purchaseOrders, v),
    meta: { action: "purchasing.purchase_order.create" },
    onSuccess: invalidate,
  });
}

export function useCreatePurchaseOrderDraft() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: (v: PurchaseOrderFormValues) =>
      createPurchaseOrderDraft(container.purchaseOrders, v),
    meta: { action: "purchasing.purchase_order.create_draft" },
    onSuccess: invalidate,
  });
}

export function useSavePurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PurchaseOrderFormValues }) =>
      savePurchaseOrder(container.purchaseOrders, id, values),
    meta: { action: "purchasing.purchase_order.update" },
    onSuccess: invalidate,
  });
}

export function usePromotePurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: PurchaseOrderFormValues }) =>
      promotePurchaseOrder(container.purchaseOrders, id, values),
    meta: { action: "purchasing.purchase_order.order" },
    onSuccess: invalidate,
  });
}

export function useReceivePurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: (id: string) => receivePurchaseOrder(container.purchaseOrders, id),
    meta: { action: "purchasing.purchase_order.receive" },
    onSuccess: invalidate,
  });
}

export function useCancelPurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: (id: string) => cancelPurchaseOrder(container.purchaseOrders, id),
    meta: { action: "purchasing.purchase_order.cancel" },
    onSuccess: invalidate,
  });
}

export function useDeletePurchaseOrder() {
  const invalidate = useInvalidatePurchaseOrders();
  return useMutation({
    mutationFn: (id: string) => deletePurchaseOrder(container.purchaseOrders, id),
    meta: { action: "purchasing.purchase_order.delete" },
    onSuccess: invalidate,
  });
}
