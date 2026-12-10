"use client";

import Image from "next/image";
import { useState } from "react";
import { containerClient } from "@/container.client";
import { CartLimitError } from "@/domain/cart/cart";
import type { CatalogProductDetail } from "@/domain/catalog/catalog-view";
import { discountPercent, stockLabel } from "@/domain/catalog/pricing";
import { useCart } from "../hooks/useCart";
import { formatRupiah } from "../lib/format";

/** Island client: pilih varian, lihat harga/stok, atur jumlah, tambah ke keranjang. */
export function ProductPurchasePanel({ product }: { product: CatalogProductDetail }) {
  const { add } = useCart();
  const [selectedSku, setSelectedSku] = useState(product.variants[0]?.sku ?? "");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const variant = product.variants.find((v) => v.sku === selectedSku);
  const images = variant && variant.images.length > 0 ? variant.images : product.images;
  const [imageIndex, setImageIndex] = useState(0);
  const image = images[imageIndex] ?? images[0];

  if (!variant) return <p>Produk belum tersedia.</p>;
  const discount = discountPercent(variant.price, variant.compareAtPrice);
  const maxQuantity = Math.max(1, Math.min(variant.stock, 99));
  const soldOut = variant.stock <= 0;

  function onAdd() {
    if (!variant) return;
    try {
      add({
        sku: variant.sku,
        slug: product.slug,
        productName: product.name,
        variantLabel: variant.color?.name ?? null,
        unitPrice: variant.price,
        imageUrl: image?.url ?? null,
        quantity,
      });
      containerClient.logger.log("ui.add_to_cart.click", { sku: variant.sku, quantity });
      setMessage("Ditambahkan ke keranjang");
    } catch (error) {
      setMessage(
        error instanceof CartLimitError
          ? "Keranjang penuh (maksimal 20 jenis produk)"
          : "Gagal menambahkan ke keranjang",
      );
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        <div className="relative aspect-square overflow-hidden rounded-lg bg-stone-100">
          {image ? (
            <Image
              src={image.url}
              alt={image.altText ?? product.name}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
              priority
            />
          ) : (
            <div className="flex h-full items-center justify-center text-stone-400">
              Tanpa gambar
            </div>
          )}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex gap-2">
            {images.map((img, index) => (
              <button
                type="button"
                key={img.url}
                onClick={() => setImageIndex(index)}
                aria-label={`Gambar ${index + 1}`}
                className={`relative h-16 w-16 overflow-hidden rounded border ${index === imageIndex ? "border-amber-600" : "border-stone-200"}`}
              >
                <Image src={img.url} alt="" fill sizes="64px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <p className="text-sm text-stone-500">{product.category.name}</p>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        <p className="mt-3 text-2xl font-semibold" data-testid="variant-price">
          {formatRupiah(variant.price)}
        </p>
        {variant.compareAtPrice !== null && discount !== null && (
          <p className="text-sm text-stone-500">
            <span className="line-through">{formatRupiah(variant.compareAtPrice)}</span>{" "}
            <span className="text-red-600">Hemat {discount}%</span>
          </p>
        )}
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">Varian</legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => (
              <button
                type="button"
                key={v.sku}
                onClick={() => {
                  setSelectedSku(v.sku);
                  setQuantity(1);
                  setImageIndex(0);
                  setMessage(null);
                }}
                aria-pressed={v.sku === selectedSku}
                className={`flex items-center gap-2 rounded border px-3 py-2 text-sm ${v.sku === selectedSku ? "border-amber-600 bg-amber-50" : "border-stone-300"}`}
              >
                {v.color && (
                  <span
                    className="h-4 w-4 rounded-full border"
                    style={{ background: v.color.hexCode }}
                  />
                )}
                {v.color?.name ?? v.sku}
              </button>
            ))}
          </div>
        </fieldset>
        <p
          className={`mt-4 text-sm ${soldOut ? "text-red-600" : "text-green-700"}`}
          data-testid="stock-label"
        >
          {stockLabel(variant.stock)}
        </p>
        <div className="mt-4 flex items-center gap-3">
          <label htmlFor="quantity" className="text-sm font-medium">
            Jumlah
          </label>
          <input
            id="quantity"
            type="number"
            min={1}
            max={maxQuantity}
            value={quantity}
            disabled={soldOut}
            onChange={(e) =>
              setQuantity(Math.min(maxQuantity, Math.max(1, Number(e.target.value) || 1)))
            }
            className="w-20 rounded border border-stone-300 px-2 py-1"
          />
        </div>
        <button
          type="button"
          onClick={onAdd}
          disabled={soldOut}
          className="mt-5 w-full rounded bg-stone-900 px-4 py-3 font-medium text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:bg-stone-300"
        >
          Tambah ke keranjang
        </button>
        {message && (
          <p role="status" className="mt-2 text-sm text-green-700">
            {message}
          </p>
        )}
        <div className="mt-8 space-y-3 text-sm">
          <p className="whitespace-pre-line text-stone-700">{product.description}</p>
          {product.materials && (
            <p>
              <b>Material:</b> {product.materials}
            </p>
          )}
          <p>
            <b>Dimensi:</b>{" "}
            {[
              product.dimensions.depthCm,
              product.dimensions.widthCm,
              product.dimensions.heightCm,
            ].every((d) => d === null)
              ? "-"
              : `${product.dimensions.depthCm ?? "-"} × ${product.dimensions.widthCm ?? "-"} × ${product.dimensions.heightCm ?? "-"} cm`}
          </p>
          <p>
            <b>Berat:</b> {(product.dimensions.weightGrams / 1000).toFixed(1)} kg
          </p>
        </div>
      </div>
    </div>
  );
}
