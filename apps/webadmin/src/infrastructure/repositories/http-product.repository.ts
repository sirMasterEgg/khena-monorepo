import type {
  AdminProductDetailDto,
  AdminProductListItemDto,
  ProductImportResultDto,
  ProductStatsDto,
} from "@khena/shared";
import type {
  CsvFile,
  DuplicateProductBody,
  ProductBody,
  ProductListQuery,
  ProductRepository,
} from "../../application/ports/product-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

/** Nama file yang dikirim backend pada Content-Disposition `GET /admin/products/bulk`. */
const EXPORT_FILENAME = "products.csv";

export class HttpProductRepository implements ProductRepository {
  list(query: ProductListQuery) {
    return getList<AdminProductListItemDto>("/admin/products", query);
  }
  stats() {
    return getData<ProductStatsDto>("/admin/products/stats");
  }
  get(id: string) {
    return getData<AdminProductDetailDto>(`/admin/products/${id}`);
  }
  create(body: ProductBody) {
    return sendData<AdminProductDetailDto>("post", "/admin/products", body);
  }
  update(id: string, body: Partial<ProductBody>) {
    return sendData<AdminProductDetailDto>("patch", `/admin/products/${id}`, body);
  }
  duplicate(id: string, body: DuplicateProductBody) {
    return sendData<AdminProductDetailDto>("post", `/admin/products/${id}/duplicate`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/products/${id}`);
  }
  async exportCsv(): Promise<CsvFile> {
    return { blob: await getBlob("/admin/products/bulk"), filename: EXPORT_FILENAME };
  }
  importCsv(file: File) {
    const form = new FormData();
    form.append("file", file);
    // Content-Type tidak diset manual: browser mengisi boundary multipart.
    return sendData<ProductImportResultDto>("post", "/admin/products/bulk", form);
  }
}
