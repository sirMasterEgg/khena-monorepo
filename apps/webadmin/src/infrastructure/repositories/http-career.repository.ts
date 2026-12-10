import type {
  ApplicantDto,
  CreateJobRequest,
  CreateNamedRefRequest,
  InquiryDto,
  JobDto,
  JobSummaryDto,
  LeadDto,
  NamedRefDto,
  NewsletterSubscriberDto,
  UpdateJobRequest,
} from "@khena/shared";
import type {
  ApplicantListQuery,
  ApplicantRepository,
  JobListQuery,
  JobRepository,
  NamedRefRepository,
} from "../../application/ports/career-repository.port";
import type {
  InquiryListQuery,
  InquiryRepository,
  LeadRepository,
  NewsletterRepository,
  SearchListQuery,
} from "../../application/ports/inquiry-repository.port";
import { getBlob, getData, getList, sendData } from "../http/api-client";

export class HttpJobRepository implements JobRepository {
  list(query: JobListQuery) {
    return getList<JobDto>("/admin/jobs", query);
  }
  summary() {
    return getData<JobSummaryDto>("/admin/jobs/summary");
  }
  get(id: string) {
    return getData<JobDto>(`/admin/jobs/${id}`);
  }
  create(body: CreateJobRequest) {
    return sendData<JobDto>("post", "/admin/jobs", body);
  }
  update(id: string, body: UpdateJobRequest) {
    return sendData<JobDto>("patch", `/admin/jobs/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/jobs/${id}`);
  }
}

export class HttpApplicantRepository implements ApplicantRepository {
  list(query: ApplicantListQuery) {
    return getList<ApplicantDto>("/admin/applicants", query);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/applicants/${id}`);
  }
  downloadCv(id: string) {
    return getBlob(`/admin/applicants/${id}/cv`);
  }
}

export class HttpNamedRefRepository implements NamedRefRepository {
  private readonly basePath: string;
  constructor(basePath: string) {
    this.basePath = basePath;
  }
  list() {
    return getData<NamedRefDto[]>(this.basePath);
  }
  create(body: CreateNamedRefRequest) {
    return sendData<NamedRefDto>("post", this.basePath, body);
  }
  update(id: string, body: CreateNamedRefRequest) {
    return sendData<NamedRefDto>("patch", `${this.basePath}/${id}`, body);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `${this.basePath}/${id}`);
  }
}

export class HttpInquiryRepository implements InquiryRepository {
  list(query: InquiryListQuery) {
    return getList<InquiryDto>("/admin/inquiries", query);
  }
  get(id: string) {
    return getData<InquiryDto>(`/admin/inquiries/${id}`);
  }
  markRead(id: string) {
    return sendData<InquiryDto>("post", `/admin/inquiries/${id}/read`);
  }
  toggleStar(id: string) {
    return sendData<InquiryDto>("post", `/admin/inquiries/${id}/star`);
  }
  markReplied(id: string) {
    return sendData<InquiryDto>("post", `/admin/inquiries/${id}/reply`);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/inquiries/${id}`);
  }
  downloadAttachment(id: string) {
    return getBlob(`/admin/inquiries/${id}/attachment`);
  }
}

export class HttpLeadRepository implements LeadRepository {
  list(query: SearchListQuery) {
    return getList<LeadDto>("/admin/leads", query);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/leads/${id}`);
  }
}

export class HttpNewsletterRepository implements NewsletterRepository {
  list(query: SearchListQuery) {
    return getList<NewsletterSubscriberDto>("/admin/newsletter-subscribers", query);
  }
  async remove(id: string) {
    await sendData<{ id: string }>("delete", `/admin/newsletter-subscribers/${id}`);
  }
}
