import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Supplier } from "./supplier";

export interface NewSupplier {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
}

export type SupplierPatch = Partial<Omit<NewSupplier, "id">>;

export interface SupplierRepository {
  findById(id: string): Promise<Supplier | null>;
  /** Tanpa membedakan huruf besar/kecil. */
  findByName(name: string): Promise<Supplier | null>;
  list(query: PageQuery & { search?: string }): Promise<Paginated<Supplier>>;
  create(data: NewSupplier, actor: Actor): Promise<Supplier>;
  update(id: string, patch: SupplierPatch, actor: Actor): Promise<Supplier>;
  softDelete(id: string, actor: Actor): Promise<void>;
  /** Jumlah supplier aktif (statistik PO). */
  countActive(): Promise<number>;
}
