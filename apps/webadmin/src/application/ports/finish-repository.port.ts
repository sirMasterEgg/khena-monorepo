import type { FinishDto, ListEnvelope } from "@khena/shared";

export interface FinishRepository {
  list(query: { page: number; limit: number }): Promise<ListEnvelope<FinishDto>>;
  create(input: { name: string }): Promise<FinishDto>;
  remove(id: string): Promise<void>;
}
