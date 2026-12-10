import { createHash } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const SERVER_KEY = "test-server-key";

/** Menyimulasikan notifikasi Midtrans `settlement` dengan signature yang valid. */
export async function payOrderViaWebhook(
  request: APIRequestContext,
  invoice: string,
  total: number,
) {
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

/** Data unik per pemanggilan supaya spec bisa berjalan berulang tanpa bentrok email/telepon. */
export function uniqueIdentity(prefix: string) {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  return { email: `${prefix}${stamp}@example.com`, phone: `0812${stamp.slice(-8)}` };
}
