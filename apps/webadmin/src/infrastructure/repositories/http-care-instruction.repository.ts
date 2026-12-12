import type { AdminCareInstructionDto } from "@khena/shared";
import type {
  CareInstructionInput,
  CareInstructionRepository,
} from "../../application/ports/care-instruction-repository.port";
import { getData, sendData } from "../http/api-client";

export class HttpCareInstructionRepository implements CareInstructionRepository {
  list() {
    return getData<AdminCareInstructionDto[]>("/admin/care-instructions");
  }

  create(input: CareInstructionInput) {
    return sendData<AdminCareInstructionDto>("post", "/admin/care-instructions", input);
  }

  update(id: string, input: CareInstructionInput) {
    return sendData<AdminCareInstructionDto>("patch", `/admin/care-instructions/${id}`, input);
  }

  async remove(id: string) {
    await sendData("delete", `/admin/care-instructions/${id}`);
  }
}
