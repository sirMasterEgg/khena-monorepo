import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @khena/shared berupa source TypeScript tanpa build step.
  transpilePackages: ["@khena/shared"],
  cacheComponents: true,
  partialPrefetching: true,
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
