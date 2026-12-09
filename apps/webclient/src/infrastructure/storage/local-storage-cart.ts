import type { CartStorage } from "../../application/ports/cart-storage.port";
import { type Cart, EMPTY_CART } from "../../domain/cart/cart";

const KEY = "khena.cart.v1";

function parse(raw: string | null): Cart {
  if (!raw) return EMPTY_CART;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "lines" in value &&
      Array.isArray(value.lines)
    ) {
      return value as Cart;
    }
  } catch {
    // data rusak → keranjang kosong
  }
  return EMPTY_CART;
}

/**
 * Keranjang di localStorage (keputusan owner K10). Snapshot di-cache (objek yang sama sampai ada
 * perubahan) karena `useSyncExternalStore` membandingkan dengan `===`. Tidak mengakses `window` saat import.
 */
export class LocalStorageCartStorage implements CartStorage {
  private snapshot: Cart | null = null;
  private readonly listeners = new Set<() => void>();
  private storageListener: ((event: StorageEvent) => void) | null = null;

  load(): Cart {
    if (this.snapshot === null) this.snapshot = parse(window.localStorage.getItem(KEY));
    return this.snapshot;
  }

  save(cart: Cart): void {
    this.snapshot = cart;
    window.localStorage.setItem(KEY, JSON.stringify(cart));
    for (const listener of this.listeners) listener();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    // Tab lain mengubah keranjang → muat ulang snapshot dan beri tahu pendengar.
    if (!this.storageListener) {
      this.storageListener = (event) => {
        if (event.key !== KEY) return;
        this.snapshot = parse(event.newValue);
        for (const l of this.listeners) l();
      };
      window.addEventListener("storage", this.storageListener);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }
}
