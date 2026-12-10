"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { CatalogCategory } from "@/domain/catalog/catalog-view";

const SORTS = [
  { value: "terbaru", label: "Terbaru" },
  { value: "harga-terendah", label: "Harga terendah" },
  { value: "harga-tertinggi", label: "Harga tertinggi" },
  { value: "nama", label: "Nama" },
];

/** Kontrol filter: mengubah URL (router.push) tanpa reload penuh. Pencarian dengan debounce 400 ms. */
export function ProductFilters({ categories }: { categories: CatalogCategory[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!("hal" in changes)) next.delete("hal");
    router.push(`/produk?${next.toString()}`);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: hanya bereaksi pada perubahan teks pencarian
  useEffect(() => {
    if ((params.get("q") ?? "") === q) return;
    const timer = setTimeout(() => update({ q: q.trim() || null }), 400);
    return () => clearTimeout(timer);
  }, [q]);

  return (
    <div className="mb-6 flex flex-wrap gap-3">
      <input
        aria-label="Cari produk"
        placeholder="Cari produk"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-56 rounded border border-stone-300 px-3 py-2"
      />
      <select
        aria-label="Kategori"
        value={params.get("kategori") ?? ""}
        onChange={(e) => update({ kategori: e.target.value || null })}
        className="rounded border border-stone-300 px-3 py-2"
      >
        <option value="">Semua kategori</option>
        {categories.map((c) => (
          <option key={c.id} value={c.slug}>
            {c.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Urutkan"
        value={params.get("urut") ?? "terbaru"}
        onChange={(e) => update({ urut: e.target.value === "terbaru" ? null : e.target.value })}
        className="rounded border border-stone-300 px-3 py-2"
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}
