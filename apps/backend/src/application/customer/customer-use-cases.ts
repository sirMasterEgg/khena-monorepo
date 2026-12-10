import type {
  CreateCustomerRequest,
  CustomerSegment,
  CustomerSegmentFilter,
  CustomerSort,
  UpdateCustomerRequest,
} from "@khena/shared";
import {
  averageOrder,
  type Customer,
  type CustomerWithRecent,
  normalizeCustomerEmail,
  resolveCustomerSegment,
} from "../../domain/customer/customer";
import type {
  CustomerPatch,
  CustomerRepository,
  CustomerStats,
} from "../../domain/customer/customer.repository";
import type { OrderListRow, OrderRepository } from "../../domain/order/order.repository";
import { ConflictError, NotFoundError } from "../../domain/shared/errors";
import type { PageQuery, Paginated } from "../../domain/shared/pagination";
import type { Clock } from "../ports/clock.port";
import type { CsvCodec } from "../ports/csv-codec.port";
import type { IdGenerator } from "../ports/id-generator.port";
import type { ActionContext } from "../shared/action-context";
import type { UseCase } from "../shared/use-case";

export type CustomerWithSegment = CustomerWithRecent & { segment: CustomerSegment };

function withSegment(customer: CustomerWithRecent, now: Date): CustomerWithSegment {
  return { ...customer, segment: resolveCustomerSegment(customer, now) };
}

/** Email dan telepon harus unik; `exceptId` dikecualikan saat update. */
async function assertNoDuplicate(
  customers: CustomerRepository,
  input: { email?: string; phone?: string },
  exceptId?: string,
): Promise<void> {
  if (input.email !== undefined) {
    const owner = await customers.findByEmail(input.email);
    if (owner && owner.id !== exceptId) throw new ConflictError("email already exists");
  }
  if (input.phone !== undefined) {
    const owner = await customers.findByPhone(input.phone);
    if (owner && owner.id !== exceptId) throw new ConflictError("phone already exists");
  }
}

export class CreateCustomerUseCase implements UseCase<CreateCustomerRequest, Customer> {
  readonly name = "customer.customer.create";
  constructor(
    private readonly deps: { customers: CustomerRepository; ids: IdGenerator; clock: Clock },
  ) {}

  async execute(input: CreateCustomerRequest, ctx: ActionContext): Promise<Customer> {
    const email = normalizeCustomerEmail(input.email);
    const phone = input.phone.trim();
    await assertNoDuplicate(this.deps.customers, { email, phone });
    return this.deps.customers.create(
      {
        id: this.deps.ids.next(),
        name: input.name.trim(),
        email,
        phone,
        joinedAt: this.deps.clock.now(),
      },
      ctx.actor,
    );
  }
}

export interface ListCustomersInput extends PageQuery {
  search?: string;
  segment?: CustomerSegmentFilter;
  sort?: CustomerSort;
  dir?: "asc" | "desc";
}

export class ListCustomersUseCase
  implements UseCase<ListCustomersInput, Paginated<CustomerWithSegment>>
{
  readonly name = "customer.customer.list";
  constructor(private readonly deps: { customers: CustomerRepository; clock: Clock }) {}

  async execute(input: ListCustomersInput): Promise<Paginated<CustomerWithSegment>> {
    const now = this.deps.clock.now();
    const result = await this.deps.customers.list({
      page: input.page,
      limit: input.limit,
      search: input.search?.trim() || undefined,
      segment: input.segment ?? "all",
      sort: input.sort ?? "joinedAt",
      dir: input.dir ?? "desc",
      now,
    });
    return { ...result, items: result.items.map((c) => withSegment(c, now)) };
  }
}

const CSV_COLUMNS = [
  "name",
  "email",
  "phone",
  "total_order",
  "lifetime_value",
  "average_order",
  "customer_segment",
  "joined_at",
] as const;

export class ExportCustomersCsvUseCase implements UseCase<undefined, string> {
  readonly name = "customer.customer.export_csv";
  constructor(
    private readonly deps: { customers: CustomerRepository; clock: Clock; csv: CsvCodec },
  ) {}

  async execute(): Promise<string> {
    const now = this.deps.clock.now();
    const rows = await this.deps.customers.listAll(now);
    return this.deps.csv.stringify(
      rows.map((c) => ({
        name: c.name,
        email: c.email,
        phone: c.phone,
        total_order: c.totalOrder,
        lifetime_value: c.lifetimeValue,
        average_order: averageOrder(c.totalOrder, c.lifetimeValue),
        customer_segment: resolveCustomerSegment(c, now),
        joined_at: c.joinedAt.toISOString(),
      })),
      CSV_COLUMNS,
    );
  }
}

export class CustomerStatsUseCase implements UseCase<undefined, CustomerStats> {
  readonly name = "customer.customer.stats";
  constructor(private readonly deps: { customers: CustomerRepository; clock: Clock }) {}

  execute(): Promise<CustomerStats> {
    return this.deps.customers.stats(this.deps.clock.now());
  }
}

export interface CustomerDetail {
  customer: CustomerWithSegment;
  orders: Paginated<OrderListRow>;
}

export const CUSTOMER_ORDERS_LIMIT = 10;

export class GetCustomerUseCase
  implements UseCase<{ id: string; ordersPage: number }, CustomerDetail>
{
  readonly name = "customer.customer.get";
  constructor(
    private readonly deps: { customers: CustomerRepository; orders: OrderRepository; clock: Clock },
  ) {}

  async execute(input: { id: string; ordersPage: number }): Promise<CustomerDetail> {
    const now = this.deps.clock.now();
    const customer = await this.deps.customers.findByIdWithRecent(input.id, now);
    if (!customer) throw new NotFoundError("customer not found");
    const orders = await this.deps.orders.listByCustomer(customer.id, {
      page: input.ordersPage,
      limit: CUSTOMER_ORDERS_LIMIT,
    });
    return { customer: withSegment(customer, now), orders };
  }
}

export class UpdateCustomerUseCase
  implements UseCase<UpdateCustomerRequest & { id: string }, Customer>
{
  readonly name = "customer.customer.update";
  constructor(private readonly deps: { customers: CustomerRepository }) {}

  async execute(input: UpdateCustomerRequest & { id: string }, ctx: ActionContext) {
    const existing = await this.deps.customers.findById(input.id);
    if (!existing) throw new NotFoundError("customer not found");

    const patch: CustomerPatch = {};
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.email !== undefined) patch.email = normalizeCustomerEmail(input.email);
    if (input.phone !== undefined) patch.phone = input.phone.trim();
    if (input.internalNotes !== undefined) {
      patch.internalNotes = input.internalNotes?.trim() ? input.internalNotes : null;
    }
    await assertNoDuplicate(
      this.deps.customers,
      { email: patch.email, phone: patch.phone },
      existing.id,
    );
    if (Object.keys(patch).length === 0) return existing;
    return this.deps.customers.update(existing.id, patch, ctx.actor);
  }
}
