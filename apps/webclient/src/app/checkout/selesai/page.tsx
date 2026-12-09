import type { Metadata } from "next";
import { Suspense } from "react";
import { PageView } from "@/presentation/components/PageView";
import { CheckoutDoneView } from "@/presentation/views/CheckoutDoneView";

export const metadata: Metadata = { title: "Status pembayaran" };

export default function CheckoutDonePage() {
  return (
    <>
      <PageView route="/checkout/selesai" />
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <CheckoutDoneView />
      </Suspense>
    </>
  );
}
