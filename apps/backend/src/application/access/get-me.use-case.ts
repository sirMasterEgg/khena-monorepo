import type { MeDto } from "@khena/shared";
import type { UseCase } from "../shared/use-case";
import { toMeDto } from "./access.mappers";
import type { CurrentAdmin } from "./current-admin";

export class GetMeUseCase implements UseCase<{ current: CurrentAdmin }, MeDto> {
  readonly name = "access.me.get";

  async execute(input: { current: CurrentAdmin }): Promise<MeDto> {
    return toMeDto(input.current);
  }
}
