import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetail } from "@/presentation/components/account/order-detail";

export const metadata: Metadata = {
  title: "Order",
  description: "Your Khena order.",
};

// Tanpa RequireAuth: tamu bisa melacak order lewat `?token=` (atau bookmark perangkat ini).
async function OrderPageContent({ params }: PageProps<"/account/orders/[invoice]">) {
  const { invoice } = await params;
  return (
    <Suspense fallback={null}>
      <OrderDetail invoice={invoice} />
    </Suspense>
  );
}

/** Data runtime (`params`/`searchParams`) dibaca di dalam Suspense supaya cangkang halaman tetap bisa diprerender. */
export default function OrderPage(props: Parameters<typeof OrderPageContent>[0]) {
  return (
    <Suspense fallback={null}>
      <OrderPageContent {...props} />
    </Suspense>
  );
}
