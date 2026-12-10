import type { CatalogProductDetail } from "../catalog/catalog-view";

export interface CartLine {
  /** SKU varian. */
  sku: string;
  /** Base SKU produk (backend menerima slug atau SKU): dipakai untuk tautan PDP dan refresh data. */
  slug: string;
  productName: string;
  /** Nama warna. */
  variantLabel: string | null;
  /** Snapshot saat ditambahkan; diperbarui saat refresh. */
  unitPrice: number;
  imageUrl: string | null;
  quantity: number;
  /** Harga normal sebelum diskon (untuk teks dicoret di drawer). Opsional: keranjang lama tidak punya. */
  compareAtPrice?: number | null;
  /** Stok varian saat ditambahkan; membatasi tombol plus di drawer. */
  stock?: number;
  colorHex?: string | null;
}

export interface Cart {
  lines: CartLine[];
  updatedAt: string;
}

export const CART_LIMITS = { maxLines: 20, maxQuantity: 99 } as const;

export class CartLimitError extends Error {
  constructor() {
    super("cart line limit reached");
    this.name = "CartLimitError";
  }
}

export const EMPTY_CART: Cart = { lines: [], updatedAt: "" };

const clamp = (quantity: number) => Math.min(CART_LIMITS.maxQuantity, quantity);

export function addLine(cart: Cart, line: CartLine, now: Date): Cart {
  const existing = cart.lines.find((l) => l.sku === line.sku);
  if (existing) {
    return {
      lines: cart.lines.map((l) =>
        l.sku === line.sku ? { ...l, quantity: clamp(l.quantity + line.quantity) } : l,
      ),
      updatedAt: now.toISOString(),
    };
  }
  if (cart.lines.length >= CART_LIMITS.maxLines) throw new CartLimitError();
  return {
    lines: [...cart.lines, { ...line, quantity: clamp(line.quantity) }],
    updatedAt: now.toISOString(),
  };
}

export function setQuantity(cart: Cart, sku: string, quantity: number, now: Date): Cart {
  if (quantity <= 0) return removeLine(cart, sku, now);
  return {
    lines: cart.lines.map((l) => (l.sku === sku ? { ...l, quantity: clamp(quantity) } : l)),
    updatedAt: now.toISOString(),
  };
}

export function removeLine(cart: Cart, sku: string, now: Date): Cart {
  return { lines: cart.lines.filter((l) => l.sku !== sku), updatedAt: now.toISOString() };
}

export const subtotal = (cart: Cart): number =>
  cart.lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
export const itemCount = (cart: Cart): number => cart.lines.reduce((sum, l) => sum + l.quantity, 0);
export const toCheckoutItems = (cart: Cart): { sku: string; quantity: number }[] =>
  cart.lines.map((l) => ({ sku: l.sku, quantity: l.quantity }));

export type CartIssue =
  | { sku: string; kind: "unavailable" }
  | { sku: string; kind: "insufficient_stock"; stock: number }
  | { sku: string; kind: "price_changed"; previousPrice: number };

/**
 * Memperbarui harga/nama/gambar dari data terbaru. Baris bermasalah (varian hilang, stok 0, stok < qty)
 * dilaporkan lewat `issues`, TIDAK dihapus diam-diam. `products` null = produk tidak ditemukan.
 */
export function applyRefresh(
  cart: Cart,
  products: Map<string, CatalogProductDetail | null>,
): { cart: Cart; issues: CartIssue[] } {
  const issues: CartIssue[] = [];
  const lines = cart.lines.map((line) => {
    const variant = products.get(line.slug)?.variants.find((v) => v.sku === line.sku);
    const product = products.get(line.slug);
    if (!product || !variant) {
      issues.push({ sku: line.sku, kind: "unavailable" });
      return line;
    }
    if (variant.stock < line.quantity)
      issues.push({ sku: line.sku, kind: "insufficient_stock", stock: variant.stock });
    if (variant.price !== line.unitPrice)
      issues.push({ sku: line.sku, kind: "price_changed", previousPrice: line.unitPrice });
    return {
      ...line,
      productName: product.name,
      unitPrice: variant.price,
      imageUrl: variant.images[0]?.url ?? product.images[0]?.url ?? line.imageUrl,
    };
  });
  return { cart: { ...cart, lines }, issues };
}
