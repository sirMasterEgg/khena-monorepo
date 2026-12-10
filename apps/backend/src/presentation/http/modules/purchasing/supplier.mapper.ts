import type { SupplierDto } from "@khena/shared";
import type { Supplier } from "../../../../domain/purchasing/supplier";

export function toSupplierDto(supplier: Supplier): SupplierDto {
  return {
    id: supplier.id,
    name: supplier.name,
    contactPerson: supplier.contactPerson,
    phone: supplier.phone,
    email: supplier.email,
    note: supplier.note,
    createdAt: supplier.createdAt.toISOString(),
    createdBy: supplier.createdBy,
    updatedAt: supplier.updatedAt.toISOString(),
    updatedBy: supplier.updatedBy,
  };
}
