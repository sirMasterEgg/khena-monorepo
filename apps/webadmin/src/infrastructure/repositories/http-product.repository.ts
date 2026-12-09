import type {
  AdminProductDetailDto,
  AdminProductListItemDto,
  AdminVariantDto,
  ProductImageDto,
  StockMovementDto,
} from "@khena/shared";
import type {
  CreateProductInput,
  ImageUploadInput,
  ProductInfoInput,
  ProductListQuery,
  ProductRepository,
  VariantInput,
  VariantPatchInput,
} from "../../application/ports/product-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpProductRepository implements ProductRepository {
  list(query: ProductListQuery) {
    return getList<AdminProductListItemDto>("/admin/products", query);
  }
  get(id: string) {
    return getData<AdminProductDetailDto>(`/admin/products/${id}`);
  }
  create(input: CreateProductInput) {
    return sendData<AdminProductDetailDto>("post", "/admin/products", input);
  }
  update(id: string, input: Partial<ProductInfoInput>) {
    return sendData<AdminProductDetailDto>("patch", `/admin/products/${id}`, input);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/products/${id}`);
  }
  createVariant(productId: string, input: VariantInput) {
    return sendData<AdminVariantDto>("post", `/admin/products/${productId}/variants`, input);
  }
  updateVariant(id: string, input: VariantPatchInput) {
    return sendData<AdminVariantDto>("patch", `/admin/variants/${id}`, input);
  }
  async removeVariant(id: string) {
    await sendData<{ id: string }>("delete", `/admin/variants/${id}`);
  }
  adjustStock(variantId: string, input: { quantity: number; note: string }) {
    return sendData<{ variantId: string; stock: number }>(
      "post",
      `/admin/variants/${variantId}/stock-adjustments`,
      input,
    );
  }
  listMovements(variantId: string, query: { page: number; limit: number }) {
    return getList<StockMovementDto>(`/admin/variants/${variantId}/stock-movements`, query);
  }
  uploadImages(productId: string, input: ImageUploadInput) {
    const form = new FormData();
    for (const file of input.files) form.append("files", file);
    if (input.variantId) form.append("variantId", input.variantId);
    if (input.altText) form.append("altText", input.altText);
    return sendData<ProductImageDto[]>("post", `/admin/products/${productId}/images`, form);
  }
  updateImage(
    id: string,
    input: { altText?: string | null; sortOrder?: number; variantId?: string | null },
  ) {
    return sendData<ProductImageDto>("patch", `/admin/product-images/${id}`, input);
  }
  async removeImage(id: string) {
    await sendData<{ id: string }>("delete", `/admin/product-images/${id}`);
  }
}
