import type { CategoryDto, CategoryStatsDto } from "@khena/shared";
import type {
  CategoryInput,
  CategoryListQuery,
  CategoryRepository,
} from "../../application/ports/category-repository.port";
import { getData, getList, sendData } from "../http/api-client";

export class HttpCategoryRepository implements CategoryRepository {
  list(query: CategoryListQuery) {
    return getList<CategoryDto>("/admin/categories", query);
  }
  stats() {
    return getData<CategoryStatsDto>("/admin/categories/stats");
  }
  get(id: string) {
    return getData<CategoryDto>(`/admin/categories/${id}`);
  }
  create(input: CategoryInput) {
    return sendData<CategoryDto>("post", "/admin/categories", input);
  }
  update(id: string, input: Partial<CategoryInput>) {
    return sendData<CategoryDto>("patch", `/admin/categories/${id}`, input);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/categories/${id}`);
  }
}
