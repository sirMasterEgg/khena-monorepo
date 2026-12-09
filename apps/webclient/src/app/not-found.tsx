import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center" data-testid="not-found">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="mt-2 text-stone-600">Halaman tidak ditemukan.</p>
      <Link href="/produk" className="mt-4 inline-block rounded bg-stone-900 px-4 py-2 text-white">
        Lihat produk
      </Link>
    </div>
  );
}
