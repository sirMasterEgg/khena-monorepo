// Composition root untuk SERVER COMPONENT (katalog publik saja). TIDAK boleh diimpor dari client component.

import { createHttpClient } from "./infrastructure/http/http-client";
import { HttpCatalogRepository } from "./infrastructure/repositories/http-catalog.repository";

const http = createHttpClient({ credentials: "omit" });

export const containerServer = { catalog: new HttpCatalogRepository(http) };
