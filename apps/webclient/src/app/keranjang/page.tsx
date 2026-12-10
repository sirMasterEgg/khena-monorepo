import type { Metadata } from "next";
import { CartView } from "@/presentation/views/CartView";

export const metadata: Metadata = { title: "Keranjang" };

export default function CartPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Keranjang</h1>
      <CartView />
    </>
  );
}
