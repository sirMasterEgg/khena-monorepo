import Image from "next/image";
import Link from "next/link";
import type { CatalogProductSummary } from "@/domain/catalog/catalog-view";
import { discountPercent } from "@/domain/catalog/pricing";
import { formatRupiah } from "../lib/format";

export function ProductCard({ product }: { product: CatalogProductSummary }) {
  const discount = discountPercent(product.price, product.compareAtPrice);
  return (
    <Link
      href={`/produk/${product.slug}`}
      className="group block overflow-hidden rounded-lg border border-stone-200 bg-white hover:shadow-md"
      data-testid="product-card"
    >
      <div className="relative aspect-square bg-stone-100">
        {product.image ? (
          <Image
            src={product.image.url}
            alt={product.image.altText ?? product.name}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-stone-400">
            Tanpa gambar
          </div>
        )}
        {!product.inStock && (
          <span className="absolute left-2 top-2 rounded bg-stone-900 px-2 py-0.5 text-xs text-white">
            Stok habis
          </span>
        )}
      </div>
      <div className="p-3">
        <p className="text-xs text-stone-500">{product.category.name}</p>
        <h3 className="font-medium group-hover:text-amber-700">{product.name}</h3>
        <p className="mt-1 font-semibold">{formatRupiah(product.price)}</p>
        {product.compareAtPrice !== null && discount !== null && (
          <p className="text-xs text-stone-500">
            <span className="line-through">{formatRupiah(product.compareAtPrice)}</span>{" "}
            <span className="text-red-600">Hemat {discount}%</span>
          </p>
        )}
      </div>
    </Link>
  );
}
