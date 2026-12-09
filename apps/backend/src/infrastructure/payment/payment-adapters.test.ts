import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { PaymentProviderError } from "../../domain/shared/errors";
import { FAKE_PAYMENT_FAILURE_AMOUNT, FakePaymentGateway } from "./fake-payment-gateway";
import { MidtransPaymentGateway } from "./midtrans-payment-gateway";
import { computeMidtransSignature, verifyMidtransSignature } from "./midtrans-signature";

const SERVER_KEY = "SB-Mid-server-rahasia";
const notification = { orderId: "WEB-202612-0001", statusCode: "200", grossAmount: "4515000.00" };

describe("verifyMidtransSignature", () => {
  it("menerima signature sha512(order_id + status_code + gross_amount + server_key)", () => {
    const signatureKey = createHash("sha512")
      .update(
        `${notification.orderId}${notification.statusCode}${notification.grossAmount}${SERVER_KEY}`,
      )
      .digest("hex");
    expect(computeMidtransSignature(notification, SERVER_KEY)).toBe(signatureKey);
    expect(verifyMidtransSignature({ ...notification, signatureKey }, SERVER_KEY)).toBe(true);
  });

  it("menolak signature salah, server key lain, atau data yang diubah", () => {
    const signatureKey = computeMidtransSignature(notification, SERVER_KEY);
    expect(verifyMidtransSignature({ ...notification, signatureKey: "salah" }, SERVER_KEY)).toBe(
      false,
    );
    expect(verifyMidtransSignature({ ...notification, signatureKey: "" }, SERVER_KEY)).toBe(false);
    expect(verifyMidtransSignature({ ...notification, signatureKey }, "server-key-lain")).toBe(
      false,
    );
    expect(
      verifyMidtransSignature({ ...notification, grossAmount: "1.00", signatureKey }, SERVER_KEY),
    ).toBe(false);
    expect(
      verifyMidtransSignature({ ...notification, signatureKey: `${signatureKey}00` }, SERVER_KEY),
    ).toBe(false);
  });
});

describe("FakePaymentGateway", () => {
  const gateway = new FakePaymentGateway({
    serverKey: SERVER_KEY,
    finishRedirectUrl: "http://localhost:3100/checkout/selesai",
  });
  const request = (grossAmount: number) => ({
    invoiceNumber: "WEB-202612-0001",
    grossAmount,
    items: [{ id: "A", name: "A", price: grossAmount, quantity: 1 }],
    customer: { name: "Budi", email: "b@x.com", phone: "0812" },
    shippingAddress: {
      name: "Budi",
      phone: "0812",
      address: "Jl",
      city: "Bandung",
      postalCode: "40115",
    },
    expiryHours: 24,
  });

  it("membuat token dan URL deterministik", async () => {
    expect(await gateway.createPayment(request(1000))).toEqual({
      token: "fake-WEB-202612-0001",
      redirectUrl: "http://localhost:3100/checkout/selesai?order_id=WEB-202612-0001&fake=1",
    });
  });

  it("gagal dengan PaymentProviderError untuk jumlah 13131313", async () => {
    await expect(
      gateway.createPayment(request(FAKE_PAYMENT_FAILURE_AMOUNT)),
    ).rejects.toBeInstanceOf(PaymentProviderError);
  });

  it("memverifikasi signature dengan algoritma Midtrans yang asli", () => {
    const signatureKey = computeMidtransSignature(notification, SERVER_KEY);
    expect(gateway.verifySignature({ ...notification, signatureKey })).toBe(true);
    expect(gateway.verifySignature({ ...notification, signatureKey: "x" })).toBe(false);
  });
});

describe("MidtransPaymentGateway", () => {
  const config = {
    provider: "midtrans" as const,
    midtransServerKey: SERVER_KEY,
    midtransIsProduction: false,
    finishRedirectUrl: "http://localhost:3000/checkout/selesai",
  };
  const request = {
    invoiceNumber: "WEB-202612-0001",
    grossAmount: 1_017_000,
    items: [
      {
        id: "KURSI-001-BLK",
        name: `${"Kursi Gamma yang namanya sangat panjang sekali".repeat(2)} - Hitam`,
        price: 750_000,
        quantity: 1,
      },
      { id: "SHIPPING", name: "Ongkos kirim", price: 267_000, quantity: 1 },
    ],
    customer: { name: "Budi", email: "budi@example.com", phone: "081234567890" },
    shippingAddress: {
      name: "Budi",
      phone: "081234567890",
      address: "Jl. Mawar 1",
      city: "Bandung",
      postalCode: "40115",
    },
    expiryHours: 24,
  };

  function fetchSpy(response: Response | Error) {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      if (response instanceof Error) throw response;
      return response;
    }) as typeof fetch;
    return { calls, fetchFn };
  }

  it("memanggil Snap sandbox dengan Basic auth, nama item dipotong 50 karakter, dan callbacks.finish", async () => {
    const { calls, fetchFn } = fetchSpy(
      Response.json(
        {
          token: "snap-token",
          redirect_url: "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token",
        },
        { status: 201 },
      ),
    );
    const payment = await new MidtransPaymentGateway(
      config,
      new InMemoryLogger(),
      fetchFn,
    ).createPayment(request);
    expect(payment).toEqual({
      token: "snap-token",
      redirectUrl: "https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token",
    });

    const [call] = calls;
    expect(call?.url).toBe("https://app.sandbox.midtrans.com/snap/v1/transactions");
    const headers = call?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Basic ${Buffer.from(`${SERVER_KEY}:`).toString("base64")}`);
    const body = JSON.parse(String(call?.init.body));
    expect(body.transaction_details).toEqual({
      order_id: "WEB-202612-0001",
      gross_amount: 1_017_000,
    });
    expect(body.item_details[0].name).toHaveLength(50);
    expect(body.item_details[1]).toEqual({
      id: "SHIPPING",
      name: "Ongkos kirim",
      price: 267_000,
      quantity: 1,
    });
    expect(body.customer_details.shipping_address.country_code).toBe("IDN");
    expect(body.expiry).toEqual({ unit: "hours", duration: 24 });
    expect(body.callbacks.finish).toBe("http://localhost:3000/checkout/selesai");
  });

  it("memakai host production kalau MIDTRANS_IS_PRODUCTION=true", async () => {
    const { calls, fetchFn } = fetchSpy(Response.json({ token: "t", redirect_url: "u" }));
    await new MidtransPaymentGateway(
      { ...config, midtransIsProduction: true },
      new InMemoryLogger(),
      fetchFn,
    ).createPayment(request);
    expect(calls[0]?.url).toBe("https://app.midtrans.com/snap/v1/transactions");
  });

  it("respons tanpa token/redirect_url, status error, atau jaringan gagal → PaymentProviderError tanpa membocorkan server key", async () => {
    for (const response of [
      Response.json({}),
      Response.json({ error_messages: ["x"] }, { status: 401 }),
      new Response("bukan json", { status: 502 }),
      new Error("network down"),
    ]) {
      const logger = new InMemoryLogger();
      const { fetchFn } = fetchSpy(response);
      await expect(
        new MidtransPaymentGateway(config, logger, fetchFn).createPayment(request),
      ).rejects.toBeInstanceOf(PaymentProviderError);
      expect(logger.entries("payment")[0]?.level).toBe("error");
      expect(JSON.stringify(logger.logged)).not.toContain(SERVER_KEY);
    }
  });
});
