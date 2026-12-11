import { describe, expect, it } from "bun:test";
import {
  applicationReceivedNotification,
  inquiryReceivedNotification,
  leadReceivedNotification,
  MAX_NOTIFICATION_BODY,
  newsletterSubscribedNotification,
  orderPaidNotification,
  stockNotification,
} from "./notification";

describe("builder notifikasi", () => {
  it("order dibayar", () => {
    expect(
      orderPaidNotification("n1", {
        id: "o1",
        invoiceNumber: "WEB-202612-0001",
        buyerName: "Budi",
      }),
    ).toEqual({
      id: "n1",
      type: "order_paid",
      requiredPermission: "order.read",
      title: "New paid order",
      body: "WEB-202612-0001 from Budi",
      link: "/orders/o1",
    });
  });

  it("pesan kontak", () => {
    expect(
      inquiryReceivedNotification("n1", { id: "i1", name: "Budi", subject: "Tanya sofa" }),
    ).toEqual({
      id: "n1",
      type: "inquiry_received",
      requiredPermission: "inquiry.read",
      title: "New contact message",
      body: "Budi: Tanya sofa",
      link: "/messages/i1",
    });
  });

  it("lamaran untuk lowongan dan lamaran spontan", () => {
    expect(
      applicationReceivedNotification("n1", { name: "Sari", jobTitle: "Staff Gudang" }),
    ).toEqual({
      id: "n1",
      type: "application_received",
      requiredPermission: "applicant.read",
      title: "New job application",
      body: "Sari applied for Staff Gudang",
      link: "/applications",
    });
    expect(applicationReceivedNotification("n2", { name: "Sari", jobTitle: null }).body).toBe(
      "Sari sent a general application",
    );
  });

  it("stok menipis dan habis", () => {
    const alert = { sku: "KRS-1", productName: "Kursi", qty: 4 };
    expect(stockNotification("n1", { ...alert, kind: "low" })).toEqual({
      id: "n1",
      type: "stock_low",
      requiredPermission: "stock.read",
      title: "Stock running low",
      body: "Kursi (KRS-1): 4 left",
      link: "/stocks",
    });
    expect(stockNotification("n2", { ...alert, kind: "out", qty: 0 })).toEqual({
      id: "n2",
      type: "stock_out",
      requiredPermission: "stock.read",
      title: "Out of stock",
      body: "Kursi (KRS-1) is out of stock",
      link: "/stocks",
    });
  });

  it("permintaan katalog dan subscriber newsletter", () => {
    expect(
      leadReceivedNotification("n1", {
        firstName: "Ana",
        lastName: "Putri",
        industry: "Hospitality",
      }),
    ).toEqual({
      id: "n1",
      type: "lead_received",
      requiredPermission: "lead.read",
      title: "New catalogue request",
      body: "Ana Putri (Hospitality)",
      link: "/newsletter",
    });
    expect(newsletterSubscribedNotification("n2", { email: "a@b.co" })).toEqual({
      id: "n2",
      type: "newsletter_subscribed",
      requiredPermission: "newsletter.read",
      title: "New newsletter subscriber",
      body: "a@b.co",
      link: "/newsletter",
    });
  });

  it("isi dipotong per karakter, tanpa membelah emoji", () => {
    const body = inquiryReceivedNotification("n1", {
      id: "i1",
      name: "B",
      subject: "🪑".repeat(600),
    }).body;
    expect(Array.from(body)).toHaveLength(MAX_NOTIFICATION_BODY);
    expect(body.endsWith("🪑")).toBe(true);
  });
});
