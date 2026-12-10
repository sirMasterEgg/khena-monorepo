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
