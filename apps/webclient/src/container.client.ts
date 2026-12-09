// Composition root untuk BROWSER. Aman diimpor saat server-render: tidak mengakses `window` saat import
// (akses `window` hanya di dalam method dan konstruktor logger yang memeriksa `typeof window`).
import { BetterAuthUserGateway } from "./infrastructure/auth/better-auth-user-gateway";
import { createHttpClient } from "./infrastructure/http/http-client";
import { HttpActionLogger } from "./infrastructure/logging/http-action-logger";
import { HttpCatalogRepository } from "./infrastructure/repositories/http-catalog.repository";
import { LocalStorageCartStorage } from "./infrastructure/storage/local-storage-cart";

const http = createHttpClient({ credentials: "include" });

export const containerClient = {
  http,
  logger: new HttpActionLogger(),
  auth: new BetterAuthUserGateway(),
  catalog: new HttpCatalogRepository(http),
  cart: new LocalStorageCartStorage(),
};
