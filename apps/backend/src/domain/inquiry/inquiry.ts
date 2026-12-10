import type { Attachment } from "../career/attachment";

export interface Inquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  attachment: Attachment | null;
  readAt: Date | null;
  starredAt: Date | null;
  repliedAt: Date | null;
  createdAt: Date;
}

export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  industry: string;
  marketingConsent: boolean;
  privacyConsent: boolean;
  createdAt: Date;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  source: string;
  createdAt: Date;
}

/** Email disimpan lowercase dan tanpa spasi tepi. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** `read_at` diisi sekali: memanggil ulang tidak mengubah waktu baca pertama. */
export function nextReadAt(current: Date | null, now: Date): Date {
  return current ?? now;
}

/** `starred_at` adalah toggle: terisi menjadi null, kosong menjadi sekarang. */
export function nextStarredAt(current: Date | null, now: Date): Date | null {
  return current ? null : now;
}
