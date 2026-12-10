import {
  type DataEnvelope,
  isErrorEnvelope,
  type ListEnvelope,
  type PaginationMeta,
} from "@khena/shared";
import axios, { type AxiosError, type AxiosRequestConfig } from "axios";
import { env } from "../config/env";
import { ApiError } from "./api-error";
import { csrfStore } from "./csrf-store";

const SAFE_METHODS = new Set(["get", "head", "options"]);

let onUnauthorized: (() => void) | null = null;
/** Didaftarkan presentation: dipanggil saat backend menjawab 401 (sesi berakhir). */
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

export const apiClient = axios.create({
  baseURL: `${env.apiBaseUrl}/api`,
  withCredentials: true,
  timeout: 20_000,
});

interface RetryableConfig extends AxiosRequestConfig {
  _csrfRetried?: boolean;
}

apiClient.interceptors.request.use((config) => {
  const token = csrfStore.get();
  if (token && !SAFE_METHODS.has((config.method ?? "get").toLowerCase())) {
    config.headers.set("X-CSRF-Token", token);
  }
  return config;
});

/** Ambil token CSRF baru dengan axios polos (tanpa interceptor) supaya tidak berulang tak terbatas. */
async function fetchCsrf(): Promise<string> {
  const response = await axios.get<DataEnvelope<{ csrfToken: string }>>(
    `${env.apiBaseUrl}/api/admin/auth/csrf`,
    {
      withCredentials: true,
      timeout: 20_000,
    },
  );
  return response.data.data.csrfToken;
}

async function readErrorBody(data: unknown): Promise<unknown> {
  if (!(data instanceof Blob)) return data;
  try {
    return JSON.parse(await data.text());
  } catch {
    return null;
  }
}

apiClient.interceptors.response.use(
  (response) => response.data,
  async (error: AxiosError) => {
    const config = error.config as RetryableConfig | undefined;
    // Permintaan `responseType: "blob"`: body error ikut berupa Blob, baca dulu sebagai JSON.
    const body = await readErrorBody(error.response?.data);

    if (!error.response) throw new ApiError(0, "NETWORK_ERROR", "network error");
    if (!isErrorEnvelope(body))
      throw new ApiError(error.response.status, "INTERNAL_ERROR", "internal server error");

    // Token CSRF kedaluwarsa/hilang (mis. sesi diganti): ambil token baru dan ulangi SEKALI.
    if (
      error.response.status === 403 &&
      body.error.message === "invalid csrf token" &&
      config &&
      !config._csrfRetried
    ) {
      try {
        csrfStore.set(await fetchCsrf());
        config._csrfRetried = true;
        return await apiClient.request(config);
      } catch {
        // gagal mengambil token baru: lanjut ke error asli di bawah
      }
    }
    if (error.response.status === 401) onUnauthorized?.();
    throw new ApiError(
      error.response.status,
      body.error.code,
      body.error.message,
      body.error.details,
    );
  },
);

// Interceptor sukses mengembalikan `response.data` (envelope), jadi tipe kembalian diketik manual.
export async function getData<T>(url: string, params?: object): Promise<T> {
  const envelope = (await apiClient.get(url, { params })) as unknown as DataEnvelope<T>;
  return envelope.data;
}

export async function getList<T>(url: string, params?: object): Promise<ListEnvelope<T>> {
  return (await apiClient.get(url, { params })) as unknown as ListEnvelope<T>;
}

/** Respons envelope utuh (data + meta) untuk endpoint yang `data`-nya bukan array. */
export async function getEnvelope<T>(
  url: string,
  params?: object,
): Promise<DataEnvelope<T> & { meta: PaginationMeta }> {
  return (await apiClient.get(url, { params })) as unknown as DataEnvelope<T> & {
    meta: PaginationMeta;
  };
}

/** Unduh file (respons sukses berupa file, K29). Error tetap envelope dan di-parse di interceptor. */
export async function getBlob(url: string, params?: object): Promise<Blob> {
  return (await apiClient.get(url, { params, responseType: "blob" })) as unknown as Blob;
}

export async function sendData<T>(
  method: "post" | "put" | "patch" | "delete",
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const envelope = (await apiClient.request({
    method,
    url,
    data: body,
    ...config,
  })) as unknown as DataEnvelope<T>;
  return envelope.data;
}
