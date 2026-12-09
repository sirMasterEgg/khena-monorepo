"use client";

import { useCallback, useSyncExternalStore } from "react";
import { containerClient } from "@/container.client";
import {
  addLine,
  type Cart,
  type CartLine,
  EMPTY_CART,
  itemCount,
  removeLine,
  setQuantity,
} from "@/domain/cart/cart";

const storage = containerClient.cart;

/** Keranjang dari localStorage (server-render memakai keranjang kosong). Aksi memanggil fungsi domain lalu menyimpan. */
export function useCart() {
  const cart: Cart = useSyncExternalStore(
    (listener) => storage.subscribe(listener),
    () => storage.load(),
    () => EMPTY_CART,
  );
  // false saat server-render dan hidrasi (keranjang belum dibaca dari localStorage), true sesudahnya.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const add = useCallback(
    (line: CartLine) => storage.save(addLine(storage.load(), line, new Date())),
    [],
  );
  const changeQuantity = useCallback(
    (sku: string, quantity: number) =>
      storage.save(setQuantity(storage.load(), sku, quantity, new Date())),
    [],
  );
  const remove = useCallback(
    (sku: string) => storage.save(removeLine(storage.load(), sku, new Date())),
    [],
  );
  const clear = useCallback(
    () => storage.save({ lines: [], updatedAt: new Date().toISOString() }),
    [],
  );
  const replace = useCallback((next: Cart) => storage.save(next), []);
  return {
    cart,
    ready,
    count: itemCount(cart),
    add,
    setQuantity: changeQuantity,
    remove,
    clear,
    replace,
  };
}
