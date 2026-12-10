import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Finish } from "./finish";

export interface FinishRepository {
  findById(id: string): Promise<Finish | null>;
  /** Tanpa membedakan huruf besar/kecil. */
  findByName(name: string): Promise<Finish | null>;
  list(query: PageQuery): Promise<Paginated<Finish>>;
  create(data: { id: string; name: string }, actor: Actor): Promise<Finish>;
  softDelete(id: string, actor: Actor): Promise<void>;
  countActiveColors(id: string): Promise<number>;
}
