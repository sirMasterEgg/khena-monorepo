import type { NextConfig } from "next";

// Satu-satunya pengecualian aturan "ENV hanya dibaca di infrastructure/config" (00 §9):
// konfigurasi Next dievaluasi sebelum aplikasi berjalan.
const media = new URL(
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "http://localhost:9010/khena-media",
);

const nextConfig: NextConfig = {
  // @khena/shared berupa source TypeScript tanpa build step.
  transpilePackages: ["@khena/shared"],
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
    ],
    // Host lokal (MinIO di localhost) dianggap IP privat; optimizer menolaknya kecuali diizinkan.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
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
