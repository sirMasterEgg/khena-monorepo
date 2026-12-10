import type {
  CreatePurchaseOrderDraftRequest,
  CreatePurchaseOrderRequest,
  PurchaseOrderItemInput,
  PurchaseOrderStatus,
  UpdatePurchaseOrderRequest,
} from "@khena/shared";
import type {
  PurchaseOrderListQuery,
  PurchaseOrderRepository,
  SupplierListQuery,
  SupplierRepository,
} from "../ports/purchasing-repository.port";

/** Transisi status PO yang diizinkan server (13 §3.2). Dipakai UI untuk menampilkan tombol aksi. */
export const PO_ALLOWED_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  draft: ["ordered", "cancelled"],
  ordered: ["received", "cancelled"],
  received: [],
  cancelled: [],
};

// ---------- Supplier ----------

export interface SupplierFormValues {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  note: string;
}

const emptyToUndefined = (v: string) => (v.trim() ? v.trim() : undefined);
const emptyToNull = (v: string) => (v.trim() ? v.trim() : null);

export const listSuppliers = (repo: SupplierRepository, query: SupplierListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getSupplier = (repo: SupplierRepository, id: string) => repo.get(id);

/** POST: field kosong tidak dikirim. */
export const createSupplier = (repo: SupplierRepository, v: SupplierFormValues) =>
  repo.create({
    name: v.name.trim(),
    contactPerson: emptyToUndefined(v.contactPerson),
    phone: emptyToUndefined(v.phone),
    email: emptyToUndefined(v.email),
    note: emptyToUndefined(v.note),
  });

/** PATCH: field kosong dikirim `null` supaya benar-benar dikosongkan. */
export const updateSupplier = (repo: SupplierRepository, id: string, v: SupplierFormValues) =>
  repo.update(id, {
    name: v.name.trim(),
    contactPerson: emptyToNull(v.contactPerson),
    phone: emptyToNull(v.phone),
    email: emptyToNull(v.email),
    note: emptyToNull(v.note),
  });

export const deleteSupplier = (repo: SupplierRepository, id: string) => repo.remove(id);

// ---------- Purchase order ----------

export interface PurchaseOrderFormItem {
  variantId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrderFormValues {
  supplierId: string;
  orderDate: string;
  expectedDeliveryDate: string;
  note: string;
  products: PurchaseOrderFormItem[];
}

const toItems = (v: PurchaseOrderFormValues): PurchaseOrderItemInput[] =>
  v.products.map((p) => ({ variantId: p.variantId, quantity: p.quantity, unitCost: p.unitCost }));

/** Field non-item untuk POST: field kosong tidak dikirim. */
const createBase = (v: PurchaseOrderFormValues) => ({
  supplierId: v.supplierId,
  orderDate: v.orderDate,
  expectedDeliveryDate: v.expectedDeliveryDate || undefined,
  note: v.note.trim() || undefined,
});

/** Field non-item untuk PATCH: field kosong dikirim `null`. */
const patchBase = (v: PurchaseOrderFormValues) => ({
  supplierId: v.supplierId,
  orderDate: v.orderDate,
  expectedDeliveryDate: v.expectedDeliveryDate || null,
  note: v.note.trim() || null,
});

export const listPurchaseOrders = (repo: PurchaseOrderRepository, query: PurchaseOrderListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });
export const getPurchaseOrderStats = (repo: PurchaseOrderRepository) => repo.stats();
export const getPurchaseOrder = (repo: PurchaseOrderRepository, id: string) => repo.get(id);

export const createPurchaseOrder = (repo: PurchaseOrderRepository, v: PurchaseOrderFormValues) => {
  const body: CreatePurchaseOrderRequest = { ...createBase(v), products: toItems(v) };
  return repo.create(body);
};

/** Draft boleh tanpa item: `products` di-omit kalau kosong. */
export const createPurchaseOrderDraft = (
  repo: PurchaseOrderRepository,
  v: PurchaseOrderFormValues,
) => {
  const items = toItems(v);
  const body: CreatePurchaseOrderDraftRequest = {
    ...createBase(v),
    products: items.length > 0 ? items : undefined,
  };
  return repo.createDraft(body);
};

/** Simpan perubahan: item hanya dikirim kalau ada isinya (server menolak `products: []`). */
export const savePurchaseOrder = (
  repo: PurchaseOrderRepository,
  id: string,
  v: PurchaseOrderFormValues,
) => {
  const items = toItems(v);
  const body: UpdatePurchaseOrderRequest = {
    ...patchBase(v),
    ...(items.length > 0 ? { products: items } : {}),
  };
  return repo.update(id, body);
};

/** Draft -> ordered: field form ikut dikirim agar item baru langsung terhitung. */
export const promotePurchaseOrder = (
  repo: PurchaseOrderRepository,
  id: string,
  v: PurchaseOrderFormValues,
) => repo.update(id, { ...patchBase(v), products: toItems(v), status: "ordered" });

export const receivePurchaseOrder = (repo: PurchaseOrderRepository, id: string) =>
  repo.update(id, { status: "received" });

export const cancelPurchaseOrder = (repo: PurchaseOrderRepository, id: string) =>
  repo.update(id, { status: "cancelled" });

export const deletePurchaseOrder = (repo: PurchaseOrderRepository, id: string) => repo.remove(id);
