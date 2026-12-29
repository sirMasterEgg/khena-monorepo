import { createHash } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const CAPTCHA_HEADERS = { "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" };
const SERVER_KEY = "test-server-key";

export interface CreatedOrder {
  orderId: string;
  invoiceNumber: string;
  total: number;
  trackingToken: string;
}

/** Checkout publik (provider fake) untuk menyiapkan order uji. */
export async function createOrderViaApi(
  request: APIRequest,
  items: { sku: string; quantity: number }[],
): Promise<CreatedOrder> {
  const response = await request.post(`${API}/checkout`, {
    headers: CAPTCHA_HEADERS,
    data: {
      name: "Budi E2E",
      email: "budi.e2e@example.com",
      phone: "081234567890",
      address: "Jl. Mawar 1",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
      items,
    },
  });
  if (response.status() !== 201)
    throw new Error(`checkout gagal: ${response.status()} ${await response.text()}`);
  return (await response.json()).data;
}

type APIRequest = APIRequestContext;

/** Menyimulasikan notifikasi Midtrans `settlement` dengan signature yang valid. */
export async function payOrderViaWebhook(request: APIRequest, invoice: string, total: number) {
  const gross = `${total}.00`;
  const signature = createHash("sha512").update(`${invoice}200${gross}${SERVER_KEY}`).digest("hex");
  const response = await request.post(`${API}/payments/midtrans/notification`, {
    data: {
      order_id: invoice,
      status_code: "200",
      gross_amount: gross,
      signature_key: signature,
      transaction_status: "settlement",
      payment_type: "bank_transfer",
    },
  });
  if (!response.ok()) throw new Error(`webhook gagal: ${response.status()}`);
}

/** Stok varian dari API publik katalog. */
export async function publicStock(request: APIRequest, slug: string, sku: string): Promise<number> {
  const body = await (await request.get(`${API}/products/${slug}`)).json();
  const variant = body.data.variants.find((v: { sku: string }) => v.sku === sku);
  return variant.stock;
}

/** Panggilan admin API dengan sesi browser yang sedang login (cookie ikut terkirim). */
export async function adminPost(
  page: Page,
  path: string,
  body: unknown,
): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ({ url, csrfUrl, payload }) => {
      const csrf = await fetch(csrfUrl, { credentials: "include" });
      const token = ((await csrf.json()) as { data: { csrfToken: string } }).data.csrfToken;
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify(payload),
      });
      return { status: res.status, body: await res.json().catch(() => null) };
    },
    { url: `${API}${path}`, csrfUrl: `${API}/admin/auth/csrf`, payload: body },
  );
}

/** POST publik (tanpa login) berbentuk JSON. */
export async function publicPost(request: APIRequest, path: string, data: unknown) {
  const response = await request.post(`${API}${path}`, { headers: CAPTCHA_HEADERS, data });
  if (!response.ok()) throw new Error(`POST ${path} gagal: ${response.status()}`);
}

/** POST publik multipart (form pesan kontak / lamaran). */
export async function publicForm(
  request: APIRequest,
  path: string,
  fields: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>,
) {
  const response = await request.post(`${API}${path}`, {
    headers: CAPTCHA_HEADERS,
    multipart: fields,
  });
  if (!response.ok())
    throw new Error(`POST ${path} gagal: ${response.status()} ${await response.text()}`);
}
