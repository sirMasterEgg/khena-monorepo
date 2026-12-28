import "server-only";
import { type DataEnvelope, isErrorEnvelope, type ListEnvelope } from "@khena/shared";
import { cookies } from "next/headers";
import { env } from "../config/env";
import { ApiError } from "./api-error";

export interface ServerFetchOptions {
  /** Query string; nilai `undefined` otomatis dibuang. */
  query?: Record<string, string | number | undefined>;
}

function buildUrl(path: string, query?: ServerFetchOptions["query"]): string {
  const url = new URL(`${env.apiBaseUrl}/api${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

/** Harness parity: skenario fixture dipilih lewat cookie, diteruskan sebagai header ke mock API. */
async function parityHeaders(): Promise<Record<string, string>> {
  if (!env.parityMode) return {};
  const scenario = (await cookies()).get("parity_scenario")?.value;
  return scenario ? { "x-parity-scenario": scenario } : {};
}

async function rawFetch(path: string, options?: ServerFetchOptions): Promise<unknown> {
  const parity = await parityHeaders();
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options?.query), {
      headers: { Accept: "application/json", ...parity },
      // Data storefront tidak pernah di-cache (K61): perubahan admin tampil pada refresh berikutnya.
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "network error");
  }
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isErrorEnvelope(json))
      throw new ApiError(response.status, json.error.code, json.error.message, json.error.details);
    throw new ApiError(response.status, "INTERNAL_ERROR", "internal server error");
  }
  return json;
}

/**
 * Transport `fetch` untuk Server Component (konten publik, tanpa cache).
 * Endpoint bersesi tetap lewat http client browser. Membuka envelope di sini, satu kali,
 * supaya lapisan di atasnya tidak perlu tahu soal envelope.
 */
async function serverGetData<T>(path: string, options?: ServerFetchOptions): Promise<T> {
  return ((await rawFetch(path, options)) as DataEnvelope<T>).data;
}

async function serverGetList<T>(
  path: string,
  options?: ServerFetchOptions,
): Promise<ListEnvelope<T>> {
  return (await rawFetch(path, options)) as ListEnvelope<T>;
}

export interface ServerHttp {
  getData<T>(path: string, options?: ServerFetchOptions): Promise<T>;
  getList<T>(path: string, options?: ServerFetchOptions): Promise<ListEnvelope<T>>;
}

export const serverHttp: ServerHttp = { getData: serverGetData, getList: serverGetList };
