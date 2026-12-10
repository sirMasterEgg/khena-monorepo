import type { AuditDto } from "./access";

export interface SupplierDto extends AuditDto {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
}

/** Body POST /api/admin/suppliers. Email disimpan lowercase. */
export interface CreateSupplierRequest {
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
}

/** Body PATCH /api/admin/suppliers/:id. Field nullable boleh dikosongkan dengan null. */
export type UpdateSupplierRequest = Partial<CreateSupplierRequest>;
