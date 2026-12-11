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
    headers: { Origin: ADMIN_ORIGIN },
    data: OWNER,
  });
  if (!signIn.ok()) throw new Error(`login admin gagal: ${signIn.status()}`);
  const csrf = await request.get(`${API}/admin/auth/csrf`);
  if (!csrf.ok()) throw new Error(`csrf admin gagal: ${csrf.status()}`);
  const body = (await csrf.json()) as { data: { csrfToken: string } };
  return { Origin: ADMIN_ORIGIN, "X-CSRF-Token": body.data.csrfToken };
}

/** POST JSON ke admin API sebagai owner. */
export async function adminPost(
  request: APIRequestContext,
  path: string,
  data: unknown,
): Promise<void> {
  const headers = await loginAdmin(request);
  const response = await request.post(`${API}${path}`, { headers, data });
  if (!response.ok())
    throw new Error(`POST ${path} gagal: ${response.status()} ${await response.text()}`);
}
