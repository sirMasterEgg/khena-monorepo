import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getProductDetail,
  getRelatedProductSummaries,
} from "@/application/storefront/storefront.use-cases";
import { containerServer } from "@/container.server";
import { ProductDetailView } from "@/presentation/components/product/product-detail";

type ProductPageProps = {
  // `params` berupa Promise di versi Next ini — lihat dynamic-routes.md.
  params: Promise<{ sku: string }>;
};

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { sku } = await params;
  const product = await getProductDetail(containerServer.productDetail, sku);
  if (!product) return {};

  return {
    title: product.name,
    description: product.description,
  };
}

async function ProductPageContent({ params }: ProductPageProps) {
  const { sku } = await params;

  const product = await getProductDetail(containerServer.productDetail, sku);
  if (!product) notFound();

  const relatedProducts = await getRelatedProductSummaries(
    containerServer.productDetail,
    product.sku,
  );

  return <ProductDetailView product={product} relatedProducts={relatedProducts} />;
}

/** Data runtime (`params`/`searchParams`) dibaca di dalam Suspense supaya cangkang halaman tetap bisa diprerender. */
export default function ProductPage(props: Parameters<typeof ProductPageContent>[0]) {
  return (
    <Suspense fallback={null}>
      <ProductPageContent {...props} />
    </Suspense>
  );
}
