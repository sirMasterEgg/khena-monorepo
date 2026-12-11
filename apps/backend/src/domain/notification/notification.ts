import type { NotificationType, PermissionCode } from "@khena/shared";
import type { StockAlert } from "./stock-alert";

export interface NewNotification {
  id: string;
  type: NotificationType;
  requiredPermission: PermissionCode;
  title: string;
  body: string;
  /** Path halaman webadmin. */
  link: string;
}

/** Permission yang harus dimiliki admin untuk menerima tiap jenis notifikasi (K38). */
export const NOTIFICATION_PERMISSION: Record<NotificationType, PermissionCode> = {
  order_paid: "order.read",
  inquiry_received: "inquiry.read",
  application_received: "applicant.read",
  stock_low: "stock.read",
  stock_out: "stock.read",
  lead_received: "lead.read",
  newsletter_subscribed: "newsletter.read",
};

/** Notifikasi lebih tua dari ini tidak ditampilkan lagi. */
export const NOTIFICATION_WINDOW_DAYS = 30;

export const MAX_NOTIFICATION_TITLE = 255;
export const MAX_NOTIFICATION_BODY = 500;

/** Dipotong per code point, sama dengan cara Postgres menghitung panjang varchar. */
function clip(text: string, max: number): string {
  return Array.from(text).slice(0, max).join("");
}

function build(
  id: string,
  type: NotificationType,
  title: string,
  body: string,
  link: string,
): NewNotification {
  return {
    id,
    type,
    requiredPermission: NOTIFICATION_PERMISSION[type],
    title: clip(title, MAX_NOTIFICATION_TITLE),
    body: clip(body, MAX_NOTIFICATION_BODY),
    link,
  };
}

export function orderPaidNotification(
  id: string,
  order: { id: string; invoiceNumber: string; buyerName: string },
): NewNotification {
  return build(
    id,
    "order_paid",
    "New paid order",
    `${order.invoiceNumber} from ${order.buyerName}`,
    `/orders/${order.id}`,
  );
}

export function inquiryReceivedNotification(
  id: string,
  inquiry: { id: string; name: string; subject: string },
): NewNotification {
  return build(
    id,
    "inquiry_received",
    "New contact message",
    `${inquiry.name}: ${inquiry.subject}`,
    `/messages/${inquiry.id}`,
  );
}

/** `jobTitle` null = lamaran spontan. */
export function applicationReceivedNotification(
  id: string,
  application: { name: string; jobTitle: string | null },
): NewNotification {
  return build(
    id,
    "application_received",
    "New job application",
    application.jobTitle === null
      ? `${application.name} sent a general application`
      : `${application.name} applied for ${application.jobTitle}`,
    "/applications",
  );
}

export function stockNotification(id: string, alert: StockAlert): NewNotification {
  if (alert.kind === "out") {
    return build(
      id,
      "stock_out",
      "Out of stock",
      `${alert.productName} (${alert.sku}) is out of stock`,
      "/stocks",
    );
  }
  return build(
    id,
    "stock_low",
    "Stock running low",
    `${alert.productName} (${alert.sku}): ${alert.qty} left`,
    "/stocks",
  );
}

export function leadReceivedNotification(
  id: string,
  lead: { firstName: string; lastName: string; industry: string },
): NewNotification {
  return build(
    id,
    "lead_received",
    "New catalogue request",
    `${lead.firstName} ${lead.lastName} (${lead.industry})`,
    "/newsletter",
  );
}

export function newsletterSubscribedNotification(
  id: string,
  subscriber: { email: string },
): NewNotification {
  return build(
    id,
    "newsletter_subscribed",
    "New newsletter subscriber",
    subscriber.email,
    "/newsletter",
  );
}
