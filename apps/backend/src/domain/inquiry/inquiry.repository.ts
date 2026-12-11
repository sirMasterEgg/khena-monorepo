import type { Actor } from "../shared/actor";
import type { PageQuery, Paginated } from "../shared/pagination";
import type { Inquiry, Lead, NewsletterSubscriber } from "./inquiry";

export interface NewInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  attachmentId: string | null;
}

export interface InquiryFilter extends PageQuery {
  read?: boolean;
  starred?: boolean;
  replied?: boolean;
  search?: string;
}

export interface InquiryPatch {
  readAt?: Date | null;
  starredAt?: Date | null;
  repliedAt?: Date | null;
}

export interface InquiryRepository {
  findById(id: string): Promise<Inquiry | null>;
  list(filter: InquiryFilter): Promise<Paginated<Inquiry>>;
  /** Jumlah pesan yang belum dibaca (tugas tertunda dashboard). */
  countUnread(): Promise<number>;
  create(data: NewInquiry, actor: Actor): Promise<void>;
  update(id: string, patch: InquiryPatch, actor: Actor): Promise<Inquiry>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

export interface NewLead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  country: string;
  industry: string;
  marketingConsent: boolean;
  privacyConsent: boolean;
}

export interface LeadRepository {
  findById(id: string): Promise<Lead | null>;
  list(query: PageQuery & { search?: string }): Promise<Paginated<Lead>>;
  create(data: NewLead, actor: Actor): Promise<void>;
  softDelete(id: string, actor: Actor): Promise<void>;
}

export interface NewNewsletterSubscriber {
  id: string;
  email: string;
  source: string;
}

export interface NewsletterRepository {
  findById(id: string): Promise<NewsletterSubscriber | null>;
  list(query: PageQuery & { search?: string }): Promise<Paginated<NewsletterSubscriber>>;
  /** Menyimpan bila email belum terdaftar; false bila sudah ada (tahan balapan, tanpa error unik). */
  createIfAbsent(data: NewNewsletterSubscriber, actor: Actor): Promise<boolean>;
  /** Email dinormalisasi di dalam method; subscriber yang sudah dihapus tidak dihitung. */
  isSubscribed(email: string): Promise<boolean>;
  softDelete(id: string, actor: Actor): Promise<void>;
}
