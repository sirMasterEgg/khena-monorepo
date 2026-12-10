import type { CreateCustomerRequest, UpdateCustomerRequest } from "@khena/shared";
import type { CustomerListQuery, CustomerRepository } from "../ports/customer-repository.port";

/** Pilihan sort di UI lama -> pasangan `sort` + `orderDir` API. */
export const CUSTOMER_SORT_OPTIONS = {
  "ltv-desc": { sort: "ltv", orderDir: "desc" },
  "orders-desc": { sort: "totalOrder", orderDir: "desc" },
  "newest-joined": { sort: "joinedAt", orderDir: "desc" },
  "name-az": { sort: "name", orderDir: "asc" },
} as const;

export const listCustomers = (repo: CustomerRepository, query: CustomerListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });

export const getCustomerStats = (repo: CustomerRepository) => repo.stats();

export const getCustomer = (repo: CustomerRepository, id: string, ordersPage = 1) =>
  repo.get(id, ordersPage);

export const createCustomer = (repo: CustomerRepository, body: CreateCustomerRequest) =>
  repo.create({ name: body.name.trim(), email: body.email.trim(), phone: body.phone.trim() });

export const updateCustomer = (repo: CustomerRepository, id: string, body: UpdateCustomerRequest) =>
  repo.update(id, body);

export const exportCustomers = (repo: CustomerRepository) => repo.exportCsv();
