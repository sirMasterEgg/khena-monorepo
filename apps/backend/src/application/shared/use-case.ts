import type { ActionContext } from "./action-context";

/**
 * Bentuk SEMUA use case backend. `name` dipakai untuk log action, format
 * `<modul>.<entitas>.<aksi>` (mis. "catalog.product.create").
 */
export interface UseCase<I, O> {
  readonly name: string;
  execute(input: I, ctx: ActionContext): Promise<O>;
}
