"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import { CartLimitError, type CartLine, subtotal as cartSubtotal } from "@/domain/cart/cart";
import { useCart as useCartStore } from "@/presentation/hooks/useCart";
import { useToast } from "@/presentation/providers/toast-provider";

/** Bentuk item keranjang yang dipakai tampilan lama (drawer, checkout). Dipetakan dari `CartLine` domain. */
export type CartItem = {
  /** Base SKU produk: untuk menaut balik ke /product/[sku]. */
  productSku: string;
  /** SKU varian: identitas baris keranjang. */
  variantSku: string;
  name: string;
  image?: string;
  colorName?: string;
  colorHex?: string;
  /** Harga normal, dipakai untuk teks dicoret. */
  price: number;
  /** Harga yang dibayar: semua total memakai ini. */
  priceAfterDiscount: number;
  stock: number;
  qty: number;
};

export type AddToCartInput = Omit<CartItem, "qty">;

type CartContextValue = {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  /** `true` setelah keranjang selesai dibaca dari localStorage. */
  isHydrated: boolean;
  addItem: (input: AddToCartInput, qty?: number) => void;
  updateQty: (variantSku: string, qty: number) => void;
  removeItem: (variantSku: string) => void;
  /** Dipanggil setelah checkout berhasil: order sudah terbentuk di backend. */
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

/** Stok tidak tercatat (keranjang lama): jangan membatasi selain batas domain. */
const UNKNOWN_STOCK = 99;

function toItem(line: CartLine): CartItem {
  return {
    productSku: line.slug,
    variantSku: line.sku,
    name: line.productName,
    image: line.imageUrl ?? undefined,
    colorName: line.variantLabel ?? undefined,
    colorHex: line.colorHex ?? undefined,
    price: line.compareAtPrice ?? line.unitPrice,
    priceAfterDiscount: line.unitPrice,
    stock: line.stock ?? UNKNOWN_STOCK,
    qty: line.quantity,
  };
}

/**
 * Pembungkus tipis di atas keranjang localStorage 08 (`domain/cart/cart.ts`): logika tambah/ubah/hapus
 * tetap fungsi domain; provider hanya menerjemahkan ke bentuk `CartItem` yang dipakai tampilan lama.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const store = useCartStore();
  const { toast } = useToast();
  const { cart, ready, add, setQuantity, remove, clear, replace } = store;

  const items = useMemo(() => cart.lines.map(toItem), [cart]);
  const subtotal = useMemo(() => cartSubtotal(cart), [cart]);

  const addItem = useCallback(
    (input: AddToCartInput, qty = 1) => {
      const line: CartLine = {
        sku: input.variantSku,
        slug: input.productSku,
        productName: input.name,
        variantLabel: input.colorName ?? null,
        unitPrice: input.priceAfterDiscount,
        imageUrl: input.image ?? null,
        quantity: Math.max(1, Math.min(qty, input.stock)),
        compareAtPrice: input.price > input.priceAfterDiscount ? input.price : null,
        stock: input.stock,
        colorHex: input.colorHex ?? null,
      };
      try {
        const existing = cart.lines.find((l) => l.sku === line.sku);
        if (existing) {
          // Harga/stok bisa berubah sejak item masuk keranjang: segarkan dari input, jumlah dibatasi stok.
          replace({
            lines: cart.lines.map((l) =>
              l.sku === line.sku
                ? { ...line, quantity: Math.min(l.quantity + qty, input.stock) }
                : l,
            ),
            updatedAt: new Date().toISOString(),
          });
        } else {
          add(line);
        }
      } catch (error) {
        if (error instanceof CartLimitError) toast("Your bag is full.");
        else throw error;
      }
    },
    [cart, add, replace, toast],
  );

  const updateQty = useCallback(
    (variantSku: string, qty: number) => {
      const stock = cart.lines.find((l) => l.sku === variantSku)?.stock ?? UNKNOWN_STOCK;
      setQuantity(variantSku, Math.max(1, Math.min(qty, stock)));
    },
    [cart, setQuantity],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      subtotal,
      isHydrated: ready,
      addItem,
      updateQty,
      removeItem: remove,
      clearCart: clear,
    }),
    [items, subtotal, ready, addItem, updateQty, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart harus dipakai di dalam <CartProvider>");
  return ctx;
}
