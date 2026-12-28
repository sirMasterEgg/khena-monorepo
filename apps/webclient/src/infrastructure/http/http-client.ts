import {
  CAPTCHA_TOKEN_HEADER,
  type DataEnvelope,
  isErrorEnvelope,
  type ListEnvelope,
} from "@khena/shared";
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
 * Client HTTP berbasis `fetch` bawaan.
 * `credentials: "include"` hanya untuk instance browser (cookie sesi milik domain API); instance server tanpa cookie.
 * Tidak ada CSRF dan tidak ada redirect otomatis saat 401 (halaman publik tetap bisa dibuka tanpa login).
 */
export function createHttpClient(options: { credentials: RequestCredentials }) {
  async function request(
    method: string,
    path: string,
    init: {
      body?: unknown;
      form?: FormData;
      query?: Query;
      signal?: AbortSignal;
      captchaToken?: string;
    } = {},
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(buildUrl(path, init.query), {
        method,
        credentials: options.credentials,
        cache: "no-store",
        signal: init.signal,
        // FormData: browser mengisi Content-Type multipart beserta boundary-nya sendiri.
        headers: {
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(init.captchaToken ? { [CAPTCHA_TOKEN_HEADER]: init.captchaToken } : {}),
        },
        body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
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
    async getData<T>(path: string, query?: Query, signal?: AbortSignal): Promise<T> {
      return ((await request("GET", path, { query, signal })) as DataEnvelope<T>).data;
    },
    async getList<T>(path: string, query?: Query, signal?: AbortSignal): Promise<ListEnvelope<T>> {
      return (await request("GET", path, { query, signal })) as ListEnvelope<T>;
    },
    async sendData<T>(
      method: "POST" | "PATCH" | "DELETE",
      path: string,
      body?: unknown,
      options: { signal?: AbortSignal; captchaToken?: string } = {},
    ): Promise<T> {
      return ((await request(method, path, { body, ...options })) as DataEnvelope<T>).data;
    },
    /** POST multipart (lamaran kerja dengan CV, pesan kontak dengan lampiran). */
    async sendForm<T>(path: string, form: FormData, captchaToken: string): Promise<T> {
      return ((await request("POST", path, { form, captchaToken })) as DataEnvelope<T>).data;
    },
  };
}

export type HttpClient = ReturnType<typeof createHttpClient>;
