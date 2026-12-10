import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Color } from "./color";

export interface ColorListQuery extends PageQuery {
  search?: string;
}

export interface NewColor {
  id: string;
  name: string;
  hexCode: string;
  finishId?: string | null;
  swatchMediaId?: string | null;
  notes?: string | null;
}

/** Semua query baca hanya mengembalikan baris yang belum di-soft delete. */
export interface ColorRepository {
  findById(id: string): Promise<Color | null>;
  /** Tanpa membedakan huruf besar/kecil. */
  findByName(name: string): Promise<Color | null>;
  list(query: ColorListQuery): Promise<Paginated<Color>>;
  create(data: NewColor, actor: Actor): Promise<Color>;
  update(id: string, patch: Partial<Omit<NewColor, "id">>, actor: Actor): Promise<Color>;
  softDelete(id: string, actor: Actor): Promise<void>;
  countActiveVariants(id: string): Promise<number>;
}
