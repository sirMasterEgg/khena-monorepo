import { describe, expect, it } from "bun:test";
import {
  buildOrderConfirmationEmail,
  type OrderConfirmationEmailInput,
  orderTrackUrl,
} from "./order-confirmation-email";

const input: OrderConfirmationEmailInput = {
  to: "budi@example.com",
  buyerName: "Budi",
  invoiceNumber: "WEB-202612-0001",
  items: [
    { productName: "Kursi Gamma", colorName: "Hitam", quantity: 2, lineTotal: 1_500_000 },
    { productName: "Meja Beta", colorName: null, quantity: 1, lineTotal: 250_000 },
  ],
  subtotal: 1_750_000,
  shippingAmount: 39_000,
  discountAmount: 0,
  total: 1_539_000,
  paymentUrl: "https://pay.example.com/snap/abc",
  paymentExpiresAt: new Date("2026-12-10T10:00:00Z"),
  trackUrl: "http://localhost:3100/account/orders/WEB-202612-0001?token=a_b-c",
};

describe("orderTrackUrl", () => {
  it("membuang trailing slash dan menaruh token di query", () => {
    expect(orderTrackUrl("http://localhost:3100/", "WEB-202612-0001", "a_b-c")).toBe(
      "http://localhost:3100/account/orders/WEB-202612-0001?token=a_b-c",
    );
  });

  it("meng-encode karakter khusus", () => {
    expect(orderTrackUrl("http://localhost:3100", "WEB/1", "a+b&c=d")).toBe(
      "http://localhost:3100/account/orders/WEB%2F1?token=a%2Bb%26c%3Dd",
    );
  });
});

describe("buildOrderConfirmationEmail", () => {
  it("memuat invoice, setiap item, total, tautan bayar, dan tautan lacak", () => {
    const mail = buildOrderConfirmationEmail(input);

    expect(mail.to).toBe("budi@example.com");
    expect(mail.subject).toBe("Your Khena order WEB-202612-0001");
    expect(mail.text).toContain("Hi Budi,");
    expect(mail.text).toContain("received your order WEB-202612-0001.");
    expect(mail.text).toMatch(/- Kursi Gamma \(Hitam\) x 2: Rp\s?1\.500\.000\n/);
    expect(mail.text).toMatch(/- Meja Beta x 1: Rp\s?250\.000\nSubtotal: /);
    expect(mail.text).toMatch(/Shipping: Rp\s?39\.000\nTotal: Rp\s?1\.539\.000\n\n/);
    expect(mail.text).toContain(`:\n${input.paymentUrl}\n\nTrack your order from any device:\n`);
    expect(mail.text).toContain(`${input.trackUrl}\n\nKeep this email private.`);
    expect(mail.text?.endsWith("\n\nKhena")).toBe(true);
    expect(mail.html).toContain(`<a href="${input.paymentUrl}">`);
    expect(mail.html).toContain(`<a href="${input.trackUrl}">`);
    expect(mail.html).toContain("<li>Kursi Gamma (Hitam) x 2: ");
  });

  it("baris Discount hanya ada kalau diskon lebih dari nol", () => {
    expect(buildOrderConfirmationEmail(input).text).not.toContain("Discount");
    const mail = buildOrderConfirmationEmail({ ...input, discountAmount: 100_000 });
    expect(mail.text).toMatch(/Discount: -Rp\s?100\.000\nTotal: /);
    expect(mail.html).toMatch(/Discount: -Rp\s?100\.000/);
  });

  it("tanpa paymentUrl tidak ada ajakan membayar", () => {
    const mail = buildOrderConfirmationEmail({ ...input, paymentUrl: null });
    expect(mail.text).not.toContain("Complete your payment");
    expect(mail.html).not.toContain("Complete your payment");
    expect(mail.text).toMatch(/Total: [^\n]+\n\nTrack your order from any device:/);
  });

  it("menulis batas waktu bayar dalam WIB", () => {
    const { text } = buildOrderConfirmationEmail(input);
    expect(text).toContain("10 December 2026");
    expect(text).toContain("17:00 WIB");
  });

  it("meng-escape nilai dinamis di html", () => {
    const { html } = buildOrderConfirmationEmail({
      ...input,
      buyerName: '<b>Budi</b> & "Co"',
      items: [{ productName: "<img>", colorName: "'x'", quantity: 1, lineTotal: 1 }],
      trackUrl: 'http://x/"><script>',
    });
    expect(html).toContain("&lt;b&gt;Budi&lt;/b&gt; &amp; &quot;Co&quot;");
    expect(html).toContain("&lt;img&gt; (&#39;x&#39;)");
    expect(html).not.toContain("<b>Budi");
    expect(html).not.toContain("<script>");
  });
});
