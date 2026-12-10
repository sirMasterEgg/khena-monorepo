import type { Metadata } from "next";
import { OrdersView } from "@/presentation/views/OrdersView";

export const metadata: Metadata = { title: "Pesanan" };

export default function OrdersPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Pesanan</h1>
      <OrdersView />
    </>
  );
}
