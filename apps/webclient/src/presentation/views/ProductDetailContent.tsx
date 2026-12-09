import { notFound } from "next/navigation";
import { getProduct } from "@/application/catalog/catalog.use-cases";
import { containerServer } from "@/container.server";
import { ProductPurchasePanel } from "../components/ProductPurchasePanel";

/** Server component: `null` (404 backend) → halaman 404. */
export async function ProductDetailContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(containerServer.catalog, slug);
  if (!product) notFound();
  return <ProductPurchasePanel product={product} />;
}
