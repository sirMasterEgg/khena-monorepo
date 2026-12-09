export interface CreatePaymentRequest {
  /** order_id di Midtrans. */
  invoiceNumber: string;
  grossAmount: number;
  /** Jumlah price × quantity semua baris HARUS sama dengan grossAmount. */
  items: { id: string; name: string; price: number; quantity: number }[];
  customer: { name: string; email: string; phone: string };
  shippingAddress: {
    name: string;
    phone: string;
    address: string;
    city: string;
    postalCode: string;
  };
  expiryHours: number;
}

export interface CreatedPayment {
  token: string;
  redirectUrl: string;
}

export interface PaymentNotificationSignature {
  orderId: string;
  statusCode: string;
  /** String mentah dari Midtrans, mis. "4515000.00". */
  grossAmount: string;
  signatureKey: string;
}

export interface PaymentGateway {
  /** Gagal → PaymentProviderError. */
  createPayment(request: CreatePaymentRequest): Promise<CreatedPayment>;
  verifySignature(input: PaymentNotificationSignature): boolean;
}
