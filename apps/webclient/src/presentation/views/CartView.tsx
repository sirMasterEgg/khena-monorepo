"use client";

import { useQueries } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getProduct } from "@/application/catalog/catalog.use-cases";
import { containerClient } from "@/container.client";
import { applyRefresh, type CartIssue, subtotal } from "@/domain/cart/cart";
import { useCart } from "../hooks/useCart";
import { formatRupiah } from "../lib/format";

function issueText(issue: CartIssue): string {
  if (issue.kind === "unavailable") return "Produk tidak tersedia";
  if (issue.kind === "insufficient_stock")
    return issue.stock <= 0 ? "Stok habis" : `Stok tersisa ${issue.stock}`;
  return `Harga berubah (sebelumnya ${formatRupiah(issue.previousPrice)})`;
}

export function CartView() {
  const { cart, ready: hydrated, setQuantity, remove, replace } = useCart();
  const slugs = useMemo(() => [...new Set(cart.lines.map((l) => l.slug))], [cart.lines]);
  const queries = useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["cart-product", slug],
      queryFn: () => getProduct(containerClient.catalog, slug),
      staleTime: 0,
    })),
  });
  const ready = slugs.length > 0 && queries.every((q) => q.isSuccess);
  const [priceChanges, setPriceChanges] = useState<Record<string, number>>({});

  const refresh = useMemo(() => {
    if (!ready) return null;
    return applyRefresh(cart, new Map(slugs.map((slug, i) => [slug, queries[i]?.data ?? null])));
  }, [ready, cart, slugs, queries]);

  // Simpan data terbaru (harga/nama/gambar) ke keranjang, dan ingat baris yang harganya berubah.
  useEffect(() => {
    if (!refresh) return;
    const changed = refresh.issues.filter((i) => i.kind === "price_changed");
    if (changed.length > 0) {
      setPriceChanges((prev) => ({
        ...prev,
        ...Object.fromEntries(
          changed.map((i) => [i.sku, i.kind === "price_changed" ? i.previousPrice : 0]),
        ),
      }));
    }
    if (JSON.stringify(refresh.cart.lines) !== JSON.stringify(cart.lines))
      replace({ ...refresh.cart, updatedAt: cart.updatedAt });
  }, [refresh, cart.lines, cart.updatedAt, replace]);

  if (!hydrated) return <p className="py-10 text-center text-stone-500">Memuat…</p>;

  if (cart.lines.length === 0) {
    return (
      <div className="py-16 text-center">
        <p className="text-stone-600">Keranjang Anda kosong.</p>
        <Link
          href="/produk"
          className="mt-4 inline-block rounded bg-stone-900 px-5 py-2 text-white"
        >
          Lihat produk
        </Link>
      </div>
    );
  }

  const issuesBySku = new Map<string, CartIssue[]>();
  for (const issue of refresh?.issues ?? []) {
    if (issue.kind === "price_changed") continue; // ditampilkan dari priceChanges (tetap terlihat setelah harga disimpan)
    issuesBySku.set(issue.sku, [...(issuesBySku.get(issue.sku) ?? []), issue]);
  }
  const blocking = !ready || issuesBySku.size > 0;

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_320px]">
      <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200">
        {cart.lines.map((line) => (
          <li key={line.sku} className="flex gap-4 p-4" data-testid="cart-line">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded bg-stone-100">
              {line.imageUrl && (
                <Image
                  src={line.imageUrl}
                  alt={line.productName}
                  fill
                  sizes="80px"
                  className="object-cover"
                />
              )}
            </div>
            <div className="flex-1">
              <Link href={`/produk/${line.slug}`} className="font-medium hover:text-amber-700">
                {line.productName}
              </Link>
              <p className="text-sm text-stone-500">{line.variantLabel ?? line.sku}</p>
              <p className="text-sm">{formatRupiah(line.unitPrice)}</p>
              {priceChanges[line.sku] !== undefined && (
                <p className="text-xs text-amber-700">
                  Harga berubah (sebelumnya {formatRupiah(priceChanges[line.sku] ?? 0)})
                </p>
              )}
              {issuesBySku.get(line.sku)?.map((issue) => (
                <p key={issue.kind} className="text-xs text-red-600" role="alert">
                  {issueText(issue)}
                </p>
              ))}
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Kurangi ${line.productName}`}
                  onClick={() => setQuantity(line.sku, line.quantity - 1)}
                  className="h-8 w-8 rounded border"
                >
                  −
                </button>
                <output
                  aria-label={`Jumlah ${line.productName}`}
                  className="w-8 text-center"
                  data-testid="line-quantity"
                >
                  {line.quantity}
                </output>
                <button
                  type="button"
                  aria-label={`Tambah ${line.productName}`}
                  onClick={() => setQuantity(line.sku, line.quantity + 1)}
                  className="h-8 w-8 rounded border"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => remove(line.sku)}
                  className="ml-4 text-sm text-red-600 hover:underline"
                >
                  Hapus
                </button>
              </div>
            </div>
            <p className="font-semibold">{formatRupiah(line.unitPrice * line.quantity)}</p>
          </li>
        ))}
      </ul>
      <aside className="h-fit rounded-lg border border-stone-200 p-4">
        <h2 className="font-semibold">Ringkasan</h2>
        <p className="mt-3 flex justify-between">
          <span>Subtotal</span>
          <span data-testid="cart-subtotal">{formatRupiah(subtotal(cart))}</span>
        </p>
        <p className="mt-1 text-xs text-stone-500">Ongkos kirim dihitung di checkout.</p>
        {blocking ? (
          <button
            type="button"
            disabled
            className="mt-4 w-full rounded bg-stone-300 px-4 py-3 text-white"
          >
            Lanjut ke checkout
          </button>
        ) : (
          <Link
            href="/checkout"
            className="mt-4 block w-full rounded bg-stone-900 px-4 py-3 text-center font-medium text-white hover:bg-stone-700"
          >
            Lanjut ke checkout
          </Link>
        )}
      </aside>
    </div>
  );
}
