import type {
  CreateCustomerRequest,
  CustomerDetailDto,
  CustomerDto,
  CustomerListItemDto,
  CustomerSegmentFilter,
  CustomerSort,
  CustomerStatsDto,
  ListEnvelope,
  UpdateCustomerRequest,
} from "@khena/shared";

export interface CustomerListQuery {
  page: number;
  limit: number;
  search?: string;
  segment?: CustomerSegmentFilter;
  sort?: CustomerSort;
  orderDir?: "asc" | "desc";
}

export interface CsvFile {
  blob: Blob;
  filename: string;
}

export interface CustomerRepository {
  list(query: CustomerListQuery): Promise<ListEnvelope<CustomerListItemDto>>;
  stats(): Promise<CustomerStatsDto>;
  get(id: string, ordersPage: number): Promise<CustomerDetailDto>;
  create(body: CreateCustomerRequest): Promise<CustomerDto>;
  update(id: string, body: UpdateCustomerRequest): Promise<CustomerDto>;
  exportCsv(): Promise<CsvFile>;
}
