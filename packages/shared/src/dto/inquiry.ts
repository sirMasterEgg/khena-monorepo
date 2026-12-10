import type { AttachmentDto } from "./career";

export interface InquiryDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  attachment: AttachmentDto | null;
  readAt: string | null;
  starredAt: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface LeadDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  industry: string;
  marketingConsent: boolean;
  privacyConsent: boolean;
  createdAt: string;
}

export interface CreateLeadRequest {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  country: string;
  industry: string;
  marketingConsent: boolean;
  /** Wajib true. */
  privacyConsent: boolean;
}

export interface NewsletterSubscriberDto {
  id: string;
  email: string;
  source: string;
  createdAt: string;
}
