import { type DataEnvelope, isErrorEnvelope, type ListEnvelope } from "@khena/shared";
import { env } from "../config/env";
import { ApiError } from "./api-error";

type Query = object;

function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${env.apiBaseUrl}/api${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (typeof value === "string" || typeof value === "number") {
      if (value !== "") url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/**
 * Client HTTP berbasis `fetch` bawaan (supaya dilacak Next sebagai data dinamis di server component).
 * `credentials: "include"` hanya untuk instance browser (cookie sesi milik domain API); instance server tanpa cookie.
 * Tidak ada CSRF dan tidak ada redirect otomatis saat 401 (halaman publik tetap bisa dibuka tanpa login).
 */
export function createHttpClient(options: { credentials: RequestCredentials }) {
  async function request(
    method: string,
    path: string,
    body?: unknown,
    query?: Query,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(buildUrl(path, query), {
        method,
        credentials: options.credentials,
        cache: "no-store",
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "NETWORK_ERROR", "network error");
    }
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (isErrorEnvelope(json))
        throw new ApiError(
          response.status,
          json.error.code,
          json.error.message,
          json.error.details,
        );
      throw new ApiError(response.status, "INTERNAL_ERROR", "internal server error");
    }
    return json;
  }

  return {
    async getData<T>(path: string, query?: Query): Promise<T> {
      return ((await request("GET", path, undefined, query)) as DataEnvelope<T>).data;
    },
    async getList<T>(path: string, query?: Query): Promise<ListEnvelope<T>> {
      return (await request("GET", path, undefined, query)) as ListEnvelope<T>;
    },
    async sendData<T>(
      method: "POST" | "PATCH" | "DELETE",
      path: string,
      body?: unknown,
    ): Promise<T> {
      return ((await request(method, path, body)) as DataEnvelope<T>).data;
    },
  };
}

export type HttpClient = ReturnType<typeof createHttpClient>;
