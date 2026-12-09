import type { ColorDto } from "@khena/shared";
import type {
  ColorInput,
  ColorListQuery,
  ColorRepository,
} from "../../application/ports/color-repository.port";
import { getList, sendData } from "../http/api-client";

export class HttpColorRepository implements ColorRepository {
  list(query: ColorListQuery) {
    return getList<ColorDto>("/admin/colors", query);
  }
  create(input: ColorInput) {
    return sendData<ColorDto>("post", "/admin/colors", input);
  }
  update(id: string, input: Partial<ColorInput>) {
    return sendData<ColorDto>("patch", `/admin/colors/${id}`, input);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/colors/${id}`);
  }
}
