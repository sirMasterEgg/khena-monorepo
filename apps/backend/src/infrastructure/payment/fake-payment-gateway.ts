import type {
  CreatedPayment,
  CreatePaymentRequest,
  PaymentGateway,
  PaymentNotificationSignature,
} from "../../application/ports/payment-gateway.port";
import { PaymentProviderError } from "../../domain/shared/errors";
import { verifyMidtransSignature } from "./midtrans-signature";

/** Jumlah ajaib yang selalu gagal, untuk menguji jalur "gagal membuat pembayaran" (e2e/manual). */
export const FAKE_PAYMENT_FAILURE_AMOUNT = 13_131_313;

/** Pengganti Midtrans untuk development/test. Verifikasi signature tetap memakai algoritma asli. */
export class FakePaymentGateway implements PaymentGateway {
  constructor(private readonly options: { serverKey: string; finishRedirectUrl: string }) {}

  async createPayment(request: CreatePaymentRequest): Promise<CreatedPayment> {
    if (request.grossAmount === FAKE_PAYMENT_FAILURE_AMOUNT) throw new PaymentProviderError();
    return {
      token: `fake-${request.invoiceNumber}`,
      redirectUrl: `${this.options.finishRedirectUrl}?order_id=${request.invoiceNumber}&fake=1`,
    };
  }

  verifySignature(input: PaymentNotificationSignature): boolean {
    return verifyMidtransSignature(input, this.options.serverKey);
  }
}
