import type { CreateJobRequest, UpdateJobRequest } from "@khena/shared";
import type {
  ApplicantListQuery,
  ApplicantRepository,
  JobListQuery,
  JobRepository,
  NamedRefRepository,
} from "../ports/career-repository.port";

export const listJobs = (repo: JobRepository, query: JobListQuery) =>
  repo.list({ ...query, search: query.search?.trim() || undefined });
export const getJobSummary = (repo: JobRepository) => repo.summary();
export const getJob = (repo: JobRepository, id: string) => repo.get(id);
export const createJob = (repo: JobRepository, body: CreateJobRequest) => repo.create(body);
export const updateJob = (repo: JobRepository, id: string, body: UpdateJobRequest) =>
  repo.update(id, body);
export const deleteJob = (repo: JobRepository, id: string) => repo.remove(id);

export const listApplicants = (repo: ApplicantRepository, query: ApplicantListQuery) =>
  repo.list(query);
export const deleteApplicant = (repo: ApplicantRepository, id: string) => repo.remove(id);
export const downloadApplicantCv = (repo: ApplicantRepository, id: string) => repo.downloadCv(id);

export const listNamedRefs = (repo: NamedRefRepository) => repo.list();
export const createNamedRef = (repo: NamedRefRepository, name: string) =>
  repo.create({ name: name.trim() });
export const updateNamedRef = (repo: NamedRefRepository, id: string, name: string) =>
  repo.update(id, { name: name.trim() });
export const deleteNamedRef = (repo: NamedRefRepository, id: string) => repo.remove(id);
