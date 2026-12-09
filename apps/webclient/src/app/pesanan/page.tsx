import type { Metadata } from "next";
import { PageView } from "@/presentation/components/PageView";
import { OrdersView } from "@/presentation/views/OrdersView";

export const metadata: Metadata = { title: "Pesanan" };

export default function OrdersPage() {
  return (
    <>
      <PageView route="/pesanan" />
      <h1 className="mb-4 text-2xl font-bold">Pesanan</h1>
      <OrdersView />
    </>
  );
}
