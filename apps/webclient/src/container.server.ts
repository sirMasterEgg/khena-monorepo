// Composition root untuk SERVER COMPONENT (konten publik). TIDAK boleh diimpor dari client component.
import { env } from "./infrastructure/config/env";
import { createHttpClient } from "./infrastructure/http/http-client";
import { serverHttp } from "./infrastructure/http/server-fetch";
import { HttpCatalogRepository } from "./infrastructure/repositories/http-catalog.repository";
import { HttpNavigationRepository } from "./infrastructure/repositories/http-navigation.repository";

const http = createHttpClient({ credentials: "omit" });

export const containerServer = {
  config: { whatsappOrderNumber: env.whatsappOrderNumber, appUrl: env.appUrl },
  catalog: new HttpCatalogRepository(http),
  navigation: new HttpNavigationRepository(serverHttp),
};
