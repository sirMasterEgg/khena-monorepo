import type { ColorDto, ListEnvelope } from "@khena/shared";

export interface ColorListQuery {
  page: number;
  limit: number;
  search?: string;
}

export interface ColorInput {
  name: string;
  hexCode: string;
}

export interface ColorRepository {
  list(query: ColorListQuery): Promise<ListEnvelope<ColorDto>>;
  create(input: ColorInput): Promise<ColorDto>;
  update(id: string, input: Partial<ColorInput>): Promise<ColorDto>;
  remove(id: string): Promise<void>;
}
