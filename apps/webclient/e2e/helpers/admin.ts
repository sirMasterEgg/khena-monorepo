import { readFileSync } from "node:fs";
import type { APIRequestContext } from "@playwright/test";

// Admin API untuk menyiapkan data uji (pola helper e2e webadmin, tanpa membuka UI webadmin).
const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
/** Origin webadmin yang diizinkan backend e2e (`ADMIN_APP_URL`, default sama dengan `.env.test`). */
const ADMIN_ORIGIN = process.env.ADMIN_APP_URL ?? "http://localhost:5174";
const OWNER = { email: "admin@khena.local", password: "password123" };

/**
 * Login owner seed. Cookie sesi dan CSRF tersimpan di konteks `request` (terpisah dari browser),
 * hasilnya header yang wajib ikut di setiap request tulis.
 */
export async function loginAdmin(request: APIRequestContext): Promise<Record<string, string>> {
  const signIn = await request.post(`${API}/admin/auth/sign-in/email`, {
    headers: { Origin: ADMIN_ORIGIN, "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" },
    data: OWNER,
  });
  if (!signIn.ok()) throw new Error(`login admin gagal: ${signIn.status()}`);
  const csrf = await request.get(`${API}/admin/auth/csrf`);
  if (!csrf.ok()) throw new Error(`csrf admin gagal: ${csrf.status()}`);
  const body = (await csrf.json()) as { data: { csrfToken: string } };
  return { Origin: ADMIN_ORIGIN, "X-CSRF-Token": body.data.csrfToken };
}

/** PATCH JSON ke admin API sebagai owner. */
export async function adminPatch(
  request: APIRequestContext,
  path: string,
  data: unknown,
): Promise<void> {
  const headers = await loginAdmin(request);
  const response = await request.patch(`${API}${path}`, { headers, data });
  if (!response.ok())
    throw new Error(`PATCH ${path} gagal: ${response.status()} ${await response.text()}`);
}

/** POST JSON ke admin API sebagai owner; hasilnya id baris yang dibuat. */
export async function adminPost(
  request: APIRequestContext,
  path: string,
  data: unknown,
): Promise<string> {
  const headers = await loginAdmin(request);
  const response = await request.post(`${API}${path}`, { headers, data });
  if (!response.ok())
    throw new Error(`POST ${path} gagal: ${response.status()} ${await response.text()}`);
  return ((await response.json()) as { data: { id: string } }).data.id;
}

export async function adminDelete(request: APIRequestContext, path: string): Promise<void> {
  const headers = await loginAdmin(request);
  const response = await request.delete(`${API}${path}`, { headers });
  if (!response.ok())
    throw new Error(`DELETE ${path} gagal: ${response.status()} ${await response.text()}`);
}

const CATALOGUE_PDF = `${__dirname}/../fixtures/catalogue-3-pages.pdf`;

/**
 * Menerbitkan katalog PDF 3 halaman lewat CMS bila belum ada. Satu baris per page + section, jadi
 * pemanggilan berikutnya tidak mengubah apa pun.
 */
export async function ensureCatalogue(request: APIRequestContext): Promise<void> {
  const headers = await loginAdmin(request);
  const existing = await request.get(`${API}/admin/pages?page=catalogue`);
  if (((await existing.json()) as { data: unknown[] }).data.length > 0) return;
  const response = await request.post(`${API}/admin/pages`, {
    headers,
    multipart: {
      page: "catalogue",
      section: "file",
      status: "published",
      data: JSON.stringify({
        edition: "2026 Edition",
        fileUrl: "@file:pdf",
        fileName: "",
        sizeBytes: 0,
        pageCount: 0,
        updatedAt: "",
      }),
      pdf: {
        name: "catalogue-3-pages.pdf",
        mimeType: "application/pdf",
        buffer: readFileSync(CATALOGUE_PDF),
      },
    },
  });
  if (!response.ok())
    throw new Error(`upload katalog gagal: ${response.status()} ${await response.text()}`);
}
