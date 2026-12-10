import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutView } from "@/presentation/views/CheckoutView";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Checkout</h1>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <CheckoutView />
      </Suspense>
    </>
  );
}
