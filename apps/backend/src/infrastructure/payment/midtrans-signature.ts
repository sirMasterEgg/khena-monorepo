import { createHash, timingSafeEqual } from "node:crypto";
import type { PaymentNotificationSignature } from "../../application/ports/payment-gateway.port";

/** Signature notifikasi Midtrans: sha512(order_id + status_code + gross_amount + server_key), hex. */
export function computeMidtransSignature(
  input: Omit<PaymentNotificationSignature, "signatureKey">,
  serverKey: string,
): string {
  return createHash("sha512")
    .update(`${input.orderId}${input.statusCode}${input.grossAmount}${serverKey}`)
    .digest("hex");
}

/** Dibandingkan timing-safe supaya signature tidak bisa ditebak lewat selisih waktu. */
export function verifyMidtransSignature(
  input: PaymentNotificationSignature,
  serverKey: string,
): boolean {
  const expected = Buffer.from(computeMidtransSignature(input, serverKey));
  const received = Buffer.from(input.signatureKey);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
