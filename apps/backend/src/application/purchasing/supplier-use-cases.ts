import type { CreateSupplierRequest, UpdateSupplierRequest } from "@khena/shared";
import type { PurchaseOrderRepository } from "../../domain/purchasing/purchase-order.repository";
import {
  normalizeEmail,
  normalizeOptionalText,
  type Supplier,
} from "../../domain/purchasing/supplier";
import type {
  SupplierPatch,
  SupplierRepository,
} from "../../domain/purchasing/supplier.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export class CreateSupplierUseCase implements UseCase<CreateSupplierRequest, Supplier> {
  readonly name = "purchasing.supplier.create";
  constructor(private readonly deps: { suppliers: SupplierRepository; ids: IdGenerator }) {}

  async execute(input: CreateSupplierRequest, ctx: ActionContext): Promise<Supplier> {
    const name = input.name.trim();
    if (await this.deps.suppliers.findByName(name)) {
      throw new ConflictError("supplier already exists");
    }
    return this.deps.suppliers.create(
      {
        id: this.deps.ids.next(),
        name,
        contactPerson: normalizeOptionalText(input.contactPerson),
        phone: normalizeOptionalText(input.phone),
        email: normalizeEmail(input.email),
        note: normalizeOptionalText(input.note),
      },
      ctx.actor,
    );
  }
}

export class ListSuppliersUseCase
  implements UseCase<PageQuery & { search?: string }, Paginated<Supplier>>
{
  readonly name = "purchasing.supplier.list";
  constructor(private readonly deps: { suppliers: SupplierRepository }) {}
  execute(input: PageQuery & { search?: string }) {
    return this.deps.suppliers.list(input);
  }
}

export class GetSupplierUseCase implements UseCase<{ id: string }, Supplier> {
  readonly name = "purchasing.supplier.get";
  constructor(private readonly deps: { suppliers: SupplierRepository }) {}

  async execute(input: { id: string }): Promise<Supplier> {
    const supplier = await this.deps.suppliers.findById(input.id);
    if (!supplier) throw new NotFoundError("supplier not found");
    return supplier;
  }
}

export class UpdateSupplierUseCase
  implements UseCase<UpdateSupplierRequest & { id: string }, Supplier>
{
  readonly name = "purchasing.supplier.update";
  constructor(private readonly deps: { suppliers: SupplierRepository }) {}

  async execute(input: UpdateSupplierRequest & { id: string }, ctx: ActionContext) {
    const existing = await this.deps.suppliers.findById(input.id);
    if (!existing) throw new NotFoundError("supplier not found");

    const patch: SupplierPatch = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      const clash = await this.deps.suppliers.findByName(name);
      if (clash && clash.id !== existing.id) throw new ConflictError("supplier already exists");
      patch.name = name;
    }
    if (input.contactPerson !== undefined) {
      patch.contactPerson = normalizeOptionalText(input.contactPerson);
    }
    if (input.phone !== undefined) patch.phone = normalizeOptionalText(input.phone);
    if (input.email !== undefined) patch.email = normalizeEmail(input.email);
    if (input.note !== undefined) patch.note = normalizeOptionalText(input.note);
    if (Object.keys(patch).length === 0) return existing;
    return this.deps.suppliers.update(existing.id, patch, ctx.actor);
  }
}

export class DeleteSupplierUseCase implements UseCase<{ id: string }, { id: string }> {
  readonly name = "purchasing.supplier.delete";
  constructor(
    private readonly deps: {
      suppliers: SupplierRepository;
      purchaseOrders: PurchaseOrderRepository;
    },
  ) {}

  async execute(input: { id: string }, ctx: ActionContext) {
    const existing = await this.deps.suppliers.findById(input.id);
    if (!existing) throw new NotFoundError("supplier not found");
    // Mengikuti service lama: PO apa pun yang belum dihapus memblokir (bukan hanya draft/ordered).
    if ((await this.deps.purchaseOrders.countBySupplier(existing.id)) > 0) {
      throw new ConflictError("supplier still has purchase orders");
    }
    await this.deps.suppliers.softDelete(existing.id, ctx.actor);
    return { id: existing.id };
  }
}
