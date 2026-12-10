import type { NextConfig } from "next";

// Satu-satunya pengecualian aturan "ENV hanya dibaca di infrastructure/config" (00 §9):
// konfigurasi Next dievaluasi sebelum aplikasi berjalan.
const media = new URL(
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "http://localhost:9010/khena-media",
);

const nextConfig: NextConfig = {
  // @khena/shared berupa source TypeScript tanpa build step.
  transpilePackages: ["@khena/shared"],
  // Cache Components + Partial Prefetching. Konten publik di-cache lewat `fetch` dengan `revalidate`/`tags`
  // (server-fetch.ts); data runtime (`params`, `searchParams`, hook URL) dibaca di dalam <Suspense>.
  // Data per pengguna (keranjang, akun, wishlist) hanya hidup di client dan tidak pernah di-cache server.
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: media.protocol.replace(":", "") as "http" | "https",
        hostname: media.hostname,
        port: media.port,
        pathname: `${media.pathname.replace(/\/$/, "")}/**`,
      },
      // Aset mock harness visual-parity (tools/visual-parity, port 9000); sama dengan website lama.
      ...(process.env.NODE_ENV !== "production"
        ? [{ protocol: "http" as const, hostname: "localhost", port: "9000", pathname: "/**" }]
        : []),
    ],
    // Host lokal (MinIO di localhost) dianggap IP privat; optimizer menolaknya kecuali diizinkan.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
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
