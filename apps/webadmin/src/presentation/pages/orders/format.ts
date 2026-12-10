// Format Rupiah dan tanggal dipakai bersama dengan halaman Customers.
export { formatCurrency, formatDate } from "../customers/format";

/** Nama tampilan baris order: "Produk - Warna" (warna dilewati bila tidak ada). */
export function itemDisplayName(item: { productName: string; colorName: string | null }): string {
  return item.colorName ? `${item.productName} - ${item.colorName}` : item.productName;
}
