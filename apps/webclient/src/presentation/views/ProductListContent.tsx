import Link from "next/link";
import { listCategories, listProducts } from "@/application/catalog/catalog.use-cases";
import type { ProductQuery } from "@/application/ports/catalog-repository.port";
import { containerServer } from "@/container.server";
import { ProductCard } from "../components/ProductCard";
import { ProductFilters } from "../components/ProductFilters";

const SORT_MAP: Record<string, ProductQuery["sort"]> = {
  terbaru: "newest",
  "harga-terendah": "price_asc",
  "harga-tertinggi": "price_desc",
  nama: "name",
};
const LIMIT = 12;

function pick(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** searchParams `q`, `kategori`, `urut`, `hal` → query backend (`search`, `category`, `sort`, `page`). */
export async function ProductListContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(pick(sp.hal)) || 1);
  const [categories, result] = await Promise.all([
    listCategories(containerServer.catalog),
    listProducts(containerServer.catalog, {
      search: pick(sp.q),
      category: pick(sp.kategori),
      sort: SORT_MAP[pick(sp.urut) ?? "terbaru"] ?? "newest",
      page,
      limit: LIMIT,
    }),
  ]);

  const href = (target: number) => {
    const next = new URLSearchParams();
    for (const key of ["q", "kategori", "urut"] as const) {
      const value = pick(sp[key]);
      if (value) next.set(key, value);
    }
    next.set("hal", String(target));
    return `/produk?${next.toString()}`;
  };

  return (
    <>
      <ProductFilters categories={categories.data} />
      <p className="mb-4 text-sm text-stone-600" data-testid="result-count">
        {result.meta.total} produk
      </p>
      {result.data.length === 0 ? (
        <p className="py-16 text-center text-stone-500">Produk tidak ditemukan.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {result.data.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
      {result.meta.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-4" aria-label="Halaman">
          {page > 1 && (
            <Link href={href(page - 1)} className="rounded border px-3 py-1">
              Sebelumnya
            </Link>
          )}
          <span className="text-sm">
            Halaman {page} dari {result.meta.totalPages}
          </span>
          {page < result.meta.totalPages && (
            <Link href={href(page + 1)} className="rounded border px-3 py-1">
              Berikutnya
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
