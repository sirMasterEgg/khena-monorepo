import type { Cart } from "../../domain/cart/cart";

export interface CartStorage {
  load(): Cart;
  save(cart: Cart): void;
  subscribe(listener: () => void): () => void;
}
