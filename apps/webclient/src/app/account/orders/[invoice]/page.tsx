import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetail } from "@/presentation/components/account/order-detail";

export const metadata: Metadata = {
  title: "Order",
  description: "Your Khena order.",
};

// Tanpa RequireAuth: tamu bisa melacak order lewat `?token=` (atau bookmark perangkat ini).
export default async function OrderPage({ params }: PageProps<"/account/orders/[invoice]">) {
  const { invoice } = await params;
  return (
    <Suspense fallback={null}>
      <OrderDetail invoice={invoice} />
    </Suspense>
  );
}
