import type { CareInstructionDto } from "@khena/shared";
import type { CareInstructionRepository } from "../../application/ports/care-instruction-repository.port";
import { getData } from "../http/api-client";

export class HttpCareInstructionRepository implements CareInstructionRepository {
  list() {
    return getData<CareInstructionDto[]>("/admin/care-instructions");
  }
}
