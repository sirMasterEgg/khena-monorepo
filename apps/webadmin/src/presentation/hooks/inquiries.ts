import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  deleteInquiry,
  deleteLead,
  deleteNewsletterSubscriber,
  downloadInquiryAttachment,
  getInquiry,
  listInquiries,
  listLeads,
  listNewsletterSubscribers,
  markInquiryRead,
  markInquiryReplied,
  toggleInquiryStar,
} from "../../application/inquiry/inquiry.use-cases";
import type {
  InquiryListQuery,
  SearchListQuery,
} from "../../application/ports/inquiry-repository.port";
import { container } from "../../container";

const PAGE_SIZE = 20;

export function useInquiry(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["inquiries", "detail", id],
    queryFn: () => getInquiry(container.inquiries, id as string),
    enabled: Boolean(id) && enabled,
  });
}

/** Daftar pesan dengan "Load more" (scroll tak berujung di panel kiri). */
export function useInquiryFeed(read: boolean | undefined, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["inquiries", "list", { read }],
    queryFn: ({ pageParam }) =>
      listInquiries(container.inquiries, { read, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    enabled,
  });
}

/** Hanya butuh `meta.total` untuk label tab. */
export function useInquiryCount(read: boolean | undefined, enabled: boolean) {
  const query: InquiryListQuery = { page: 1, limit: 1, read };
  return useQuery({
    queryKey: ["inquiries", "count", { read }],
    queryFn: () => listInquiries(container.inquiries, query),
    enabled,
  });
}

function useInvalidateInquiries() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["inquiries"] });
}

export function useMarkInquiryRead() {
  const invalidate = useInvalidateInquiries();
  return useMutation({
    mutationFn: (id: string) => markInquiryRead(container.inquiries, id),
    meta: { action: "inquiry.inquiry.read" },
    onSuccess: invalidate,
  });
}

export function useToggleInquiryStar() {
  const invalidate = useInvalidateInquiries();
  return useMutation({
    mutationFn: (id: string) => toggleInquiryStar(container.inquiries, id),
    meta: { action: "inquiry.inquiry.star" },
    onSuccess: invalidate,
  });
}

export function useMarkInquiryReplied() {
  const invalidate = useInvalidateInquiries();
  return useMutation({
    mutationFn: (id: string) => markInquiryReplied(container.inquiries, id),
    meta: { action: "inquiry.inquiry.reply" },
    onSuccess: invalidate,
  });
}

export function useDeleteInquiry() {
  const invalidate = useInvalidateInquiries();
  return useMutation({
    mutationFn: (id: string) => deleteInquiry(container.inquiries, id),
    meta: { action: "inquiry.inquiry.delete" },
    onSuccess: invalidate,
  });
}

export function useDownloadInquiryAttachment() {
  return useMutation({
    mutationFn: (id: string) => downloadInquiryAttachment(container.inquiries, id),
    meta: { action: "inquiry.inquiry.download_attachment" },
  });
}

// ----- Lead & newsletter -----

export function useLeads(query: SearchListQuery) {
  return useQuery({
    queryKey: ["leads", query],
    queryFn: () => listLeads(container.leads, query),
    placeholderData: keepPreviousData,
  });
}

export function useDeleteLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteLead(container.leads, id),
    meta: { action: "lead.lead.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leads"] }),
  });
}

export function useNewsletterSubscribers(query: SearchListQuery) {
  return useQuery({
    queryKey: ["newsletter", query],
    queryFn: () => listNewsletterSubscribers(container.newsletter, query),
    placeholderData: keepPreviousData,
  });
}

export function useDeleteNewsletterSubscriber() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNewsletterSubscriber(container.newsletter, id),
    meta: { action: "newsletter.newsletter.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["newsletter"] }),
  });
}
