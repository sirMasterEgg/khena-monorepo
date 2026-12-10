import type { CustomerSegment } from "../enums";
import type { AdminOrderListItemDto } from "./order";

export interface CustomerDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  totalOrder: number;
  lifetimeValue: number;
  lastOrderAt: string | null;
  joinedAt: string;
  internalNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Item GET /api/admin/customers. */
export interface CustomerListItemDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  totalOrder: number;
  lifetimeValue: number;
  lastOrderAt: string | null;
  joinedAt: string;
  segment: CustomerSegment;
}

/** GET /api/admin/customers/:id. `orders` dipaginasi dengan query `ordersPage` (limit 10). */
export interface CustomerDetailDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinedAt: string;
  internalNotes: string | null;
  totalOrders: number;
  lifetimeValue: number;
  averageOrder: number;
  segment: CustomerSegment;
  orders: {
    items: AdminOrderListItemDto[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  };
}

export interface CustomerStatsDto {
  totalCustomers: number;
  vipCustomers: number;
  newThisMonth: number;
  avgLifetimeValue: number;
}

/** Body POST /api/admin/customers. Email disimpan lowercase. */
export interface CreateCustomerRequest {
  name: string;
  email: string;
  phone: string;
}

/** Body PATCH /api/admin/customers/:id. `internalNotes` boleh null untuk mengosongkan. */
export interface UpdateCustomerRequest extends Partial<CreateCustomerRequest> {
  internalNotes?: string | null;
}
