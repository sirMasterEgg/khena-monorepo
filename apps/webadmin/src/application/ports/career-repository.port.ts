import type {
  ApplicantDto,
  CreateJobRequest,
  CreateNamedRefRequest,
  JobDto,
  JobSummaryDto,
  ListEnvelope,
  NamedRefDto,
  UpdateJobRequest,
} from "@khena/shared";

export interface JobListQuery {
  page: number;
  limit: number;
  search?: string;
}

export interface JobRepository {
  list(query: JobListQuery): Promise<ListEnvelope<JobDto>>;
  summary(): Promise<JobSummaryDto>;
  get(id: string): Promise<JobDto>;
  create(body: CreateJobRequest): Promise<JobDto>;
  update(id: string, body: UpdateJobRequest): Promise<JobDto>;
  remove(id: string): Promise<void>;
}

export interface ApplicantListQuery {
  page: number;
  limit: number;
  job?: string;
  department?: string;
  employmentType?: string;
}

export interface ApplicantRepository {
  list(query: ApplicantListQuery): Promise<ListEnvelope<ApplicantDto>>;
  remove(id: string): Promise<void>;
  downloadCv(id: string): Promise<Blob>;
}

/** Department dan employment type punya CRUD yang sama. */
export interface NamedRefRepository {
  list(): Promise<NamedRefDto[]>;
  create(body: CreateNamedRefRequest): Promise<NamedRefDto>;
  update(id: string, body: CreateNamedRefRequest): Promise<NamedRefDto>;
  remove(id: string): Promise<void>;
}
