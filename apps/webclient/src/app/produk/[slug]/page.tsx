import type { Metadata } from "next";
import { Suspense } from "react";
import { getProduct } from "@/application/catalog/catalog.use-cases";
import { containerServer } from "@/container.server";
import { PageView } from "@/presentation/components/PageView";
import { ProductDetailContent } from "@/presentation/views/ProductDetailContent";

export async function generateMetadata({ params }: PageProps<"/produk/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(containerServer.catalog, slug);
  if (!product) return { title: "Produk tidak ditemukan" };
  return { title: product.name, description: product.description.slice(0, 160) };
}

export default function ProductDetailPage({ params }: PageProps<"/produk/[slug]">) {
  return (
    <>
      <PageView route="/produk/[slug]" />
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat produk…</p>}>
        <ProductDetailContent params={params} />
      </Suspense>
    </>
  );
}
