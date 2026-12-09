import Link from "next/link";
import { listCategories, listProducts } from "@/application/catalog/catalog.use-cases";
import { containerServer } from "@/container.server";
import { ProductCard } from "../components/ProductCard";

/** Server component: data publik diambil di server (SEO, tanpa spinner). */
export async function HomeContent() {
  const [categories, products] = await Promise.all([
    listCategories(containerServer.catalog),
    listProducts(containerServer.catalog, { sort: "newest", page: 1, limit: 8 }),
  ]);
  return (
    <>
      <section className="rounded-xl bg-stone-100 px-6 py-14 text-center">
        <h1 className="text-3xl font-bold md:text-4xl">Furnitur pilihan untuk rumah Anda</h1>
        <p className="mx-auto mt-3 max-w-xl text-stone-600">
          Temukan sofa, meja, dan kursi berkualitas dengan harga jelas dan pengiriman ke seluruh
          Indonesia.
        </p>
        <Link
          href="/produk"
          className="mt-6 inline-block rounded bg-stone-900 px-6 py-3 font-medium text-white hover:bg-stone-700"
        >
          Lihat Produk
        </Link>
      </section>
      <section className="mt-10">
        <h2 className="mb-4 text-xl font-semibold">Kategori</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {categories.data.map((category) => (
            <Link
              key={category.id}
              href={`/produk?kategori=${category.slug}`}
              className="rounded-lg border border-stone-200 px-4 py-6 text-center font-medium hover:border-amber-600 hover:text-amber-700"
            >
              {category.name}
            </Link>
          ))}
        </div>
      </section>
      <section className="mt-10">
        <h2 className="mb-4 text-xl font-semibold">Produk terbaru</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {products.data.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </>
  );
}
