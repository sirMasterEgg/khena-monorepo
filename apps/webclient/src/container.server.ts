// Composition root untuk SERVER COMPONENT (katalog publik saja). TIDAK boleh diimpor dari client component.
import { createHttpClient } from "./infrastructure/http/http-client";

const http = createHttpClient({ credentials: "omit" });

export const containerServer = { http };
