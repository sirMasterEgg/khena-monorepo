import type { Metadata } from "next";
import { Suspense } from "react";
import { PageView } from "@/presentation/components/PageView";
import { ProductListContent } from "@/presentation/views/ProductListContent";

export const metadata: Metadata = { title: "Produk" };

export default function ProductsPage({ searchParams }: PageProps<"/produk">) {
  return (
    <>
      <PageView route="/produk" />
      <h1 className="mb-4 text-2xl font-bold">Produk</h1>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat produk…</p>}>
        <ProductListContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
