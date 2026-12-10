import type {
  InquiryListQuery,
  InquiryRepository,
  LeadRepository,
  NewsletterRepository,
  SearchListQuery,
} from "../ports/inquiry-repository.port";

export const listInquiries = (repo: InquiryRepository, query: InquiryListQuery) => repo.list(query);
export const getInquiry = (repo: InquiryRepository, id: string) => repo.get(id);
export const markInquiryRead = (repo: InquiryRepository, id: string) => repo.markRead(id);
export const toggleInquiryStar = (repo: InquiryRepository, id: string) => repo.toggleStar(id);
/** Hanya mencatat `repliedAt`; email dikirim klien lewat `mailto:`. */
export const markInquiryReplied = (repo: InquiryRepository, id: string) => repo.markReplied(id);
export const deleteInquiry = (repo: InquiryRepository, id: string) => repo.remove(id);
export const downloadInquiryAttachment = (repo: InquiryRepository, id: string) =>
  repo.downloadAttachment(id);

export const listLeads = (repo: LeadRepository, query: SearchListQuery) => repo.list(query);
export const deleteLead = (repo: LeadRepository, id: string) => repo.remove(id);

export const listNewsletterSubscribers = (repo: NewsletterRepository, query: SearchListQuery) =>
  repo.list(query);
export const deleteNewsletterSubscriber = (repo: NewsletterRepository, id: string) =>
  repo.remove(id);
