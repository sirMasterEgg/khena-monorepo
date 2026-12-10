import type {
  CreateCustomerRequest,
  CustomerDetailDto,
  CustomerDto,
  CustomerListItemDto,
  CustomerStatsDto,
  UpdateCustomerRequest,
} from "@khena/shared";
import type {
  CsvFile,
  CustomerListQuery,
  CustomerRepository,
} from "../../application/ports/customer-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

/** Nama file pada Content-Disposition `GET /admin/customers/bulk`. */
const EXPORT_FILENAME = "customers.csv";

export class HttpCustomerRepository implements CustomerRepository {
  list(query: CustomerListQuery) {
    return getList<CustomerListItemDto>("/admin/customers", query);
  }
  stats() {
    return getData<CustomerStatsDto>("/admin/customers/stats");
  }
  get(id: string, ordersPage: number) {
    return getData<CustomerDetailDto>(`/admin/customers/${id}`, { ordersPage });
  }
  create(body: CreateCustomerRequest) {
    return sendData<CustomerDto>("post", "/admin/customers", body);
  }
  update(id: string, body: UpdateCustomerRequest) {
    return sendData<CustomerDto>("patch", `/admin/customers/${id}`, body);
  }
  async exportCsv(): Promise<CsvFile> {
    return { blob: await getBlob("/admin/customers/bulk"), filename: EXPORT_FILENAME };
  }
}
