import type { Metadata } from "next";
import { PageView } from "@/presentation/components/PageView";
import { CartView } from "@/presentation/views/CartView";

export const metadata: Metadata = { title: "Keranjang" };

export default function CartPage() {
  return (
    <>
      <PageView route="/keranjang" />
      <h1 className="mb-4 text-2xl font-bold">Keranjang</h1>
      <CartView />
    </>
  );
}
