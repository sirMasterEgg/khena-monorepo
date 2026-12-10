import type { CreateCustomerRequest, UpdateCustomerRequest } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCustomer,
  exportCustomers,
  getCustomer,
  getCustomerStats,
  listCustomers,
  updateCustomer,
} from "../../application/customer/customer.use-cases";
import type { CustomerListQuery } from "../../application/ports/customer-repository.port";
import { container } from "../../container";

export function useCustomers(query: CustomerListQuery, enabled = true) {
  return useQuery({
    queryKey: ["customers", "list", query],
    queryFn: () => listCustomers(container.customers, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCustomerStats() {
  return useQuery({
    queryKey: ["customers", "stats"],
    queryFn: () => getCustomerStats(container.customers),
  });
}

export function useCustomer(id: string | undefined, ordersPage = 1) {
  return useQuery({
    queryKey: ["customers", "detail", id ?? "", ordersPage],
    queryFn: () => getCustomer(container.customers, id as string, ordersPage),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
  });
}

export function useCreateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCustomerRequest) => createCustomer(container.customers, body),
    meta: { action: "customer.customer.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customers"] }),
  });
}

export function useUpdateCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCustomerRequest }) =>
      updateCustomer(container.customers, id, body),
    meta: { action: "customer.customer.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customers"] }),
  });
}

export function useExportCustomers() {
  return useMutation({
    mutationFn: () => exportCustomers(container.customers),
    meta: { action: "customer.customer.export" },
  });
}
