import { createHash } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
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
