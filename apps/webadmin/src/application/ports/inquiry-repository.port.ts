import type { InquiryDto, LeadDto, ListEnvelope, NewsletterSubscriberDto } from "@khena/shared";

export interface InquiryListQuery {
  page: number;
  limit: number;
  read?: boolean;
  starred?: boolean;
  replied?: boolean;
  search?: string;
}

export interface InquiryRepository {
  list(query: InquiryListQuery): Promise<ListEnvelope<InquiryDto>>;
  get(id: string): Promise<InquiryDto>;
  markRead(id: string): Promise<InquiryDto>;
  toggleStar(id: string): Promise<InquiryDto>;
  markReplied(id: string): Promise<InquiryDto>;
  remove(id: string): Promise<void>;
  downloadAttachment(id: string): Promise<Blob>;
}

export interface SearchListQuery {
  page: number;
  limit: number;
  search?: string;
}

export interface LeadRepository {
  list(query: SearchListQuery): Promise<ListEnvelope<LeadDto>>;
  remove(id: string): Promise<void>;
}

export interface NewsletterRepository {
  list(query: SearchListQuery): Promise<ListEnvelope<NewsletterSubscriberDto>>;
  remove(id: string): Promise<void>;
}
