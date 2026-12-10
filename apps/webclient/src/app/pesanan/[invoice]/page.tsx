import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderDetailView } from "@/presentation/views/OrderDetailView";

export const metadata: Metadata = { title: "Detail pesanan" };

async function Detail({ params }: { params: Promise<{ invoice: string }> }) {
  const { invoice } = await params;
  return <OrderDetailView invoice={invoice} />;
}

export default function OrderDetailPage({ params }: PageProps<"/pesanan/[invoice]">) {
  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}
