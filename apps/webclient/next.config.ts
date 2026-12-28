import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @khena/shared berupa source TypeScript tanpa build step.
  transpilePackages: ["@khena/shared"],
  // Storefront memakai model caching lama (fetch `revalidate`/`tags` di server-fetch.ts) seperti
  // khena-website; Cache Components (08) dimatikan karena hampir semua halaman membaca searchParams/cookie.
  // Gambar dimuat browser langsung dari URL aslinya (R2/CDN), tidak lewat optimizer `/_next/image`.
  images: { unoptimized: true },
  // URL 08 (bahasa Indonesia) tetap hidup lewat 308. Ditambah bertahap: hanya bila rute pengganti sudah ada.
  async redirects() {
    return [
      { source: "/produk", destination: "/shop", permanent: true },
      { source: "/produk/:slug", destination: "/product/:slug", permanent: true },
      // Sign in, sign up, dan keranjang kini berupa drawer; parameter dibaca UrlOverlayTrigger.
      { source: "/masuk", destination: "/?auth=signin", permanent: true },
      { source: "/daftar", destination: "/?auth=signup", permanent: true },
      { source: "/keranjang", destination: "/?cart=open", permanent: true },
      { source: "/checkout/selesai", destination: "/checkout/finish", permanent: true },
      { source: "/akun", destination: "/account", permanent: true },
      { source: "/pesanan", destination: "/account?tab=orders", permanent: true },
      { source: "/pesanan/:invoice", destination: "/account/orders/:invoice", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
