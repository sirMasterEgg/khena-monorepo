import type { CreateJobRequest, UpdateJobRequest } from "@khena/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createJob,
  createNamedRef,
  deleteApplicant,
  deleteJob,
  deleteNamedRef,
  downloadApplicantCv,
  getJob,
  getJobSummary,
  listApplicants,
  listJobs,
  listNamedRefs,
  updateJob,
  updateNamedRef,
} from "../../application/career/career.use-cases";
import type {
  ApplicantListQuery,
  JobListQuery,
} from "../../application/ports/career-repository.port";
import { container } from "../../container";

export function useJobs(query: JobListQuery, enabled = true) {
  return useQuery({
    queryKey: ["jobs", "list", query],
    queryFn: () => listJobs(container.jobs, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useJobSummary() {
  return useQuery({
    queryKey: ["jobs", "summary"],
    queryFn: () => getJobSummary(container.jobs),
  });
}

export function useJob(id: string | undefined) {
  return useQuery({
    queryKey: ["jobs", "detail", id],
    queryFn: () => getJob(container.jobs, id as string),
    enabled: Boolean(id),
  });
}

export function useCreateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateJobRequest) => createJob(container.jobs, body),
    meta: { action: "job.job.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["jobs"] }),
  });
}

export function useUpdateJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateJobRequest }) =>
      updateJob(container.jobs, id, body),
    meta: { action: "job.job.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["jobs"] }),
  });
}

export function useDeleteJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteJob(container.jobs, id),
    meta: { action: "job.job.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["jobs"] }),
  });
}

export function useApplicants(query: ApplicantListQuery, enabled = true) {
  return useQuery({
    queryKey: ["applicants", query],
    queryFn: () => listApplicants(container.applicants, query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useDeleteApplicant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteApplicant(container.applicants, id),
    meta: { action: "applicant.applicant.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["applicants"] }),
  });
}

export function useDownloadApplicantCv() {
  return useMutation({
    mutationFn: (id: string) => downloadApplicantCv(container.applicants, id),
    meta: { action: "applicant.applicant.download_cv" },
  });
}

// ----- Department & employment type (opsi form lowongan) -----

export function useDepartments() {
  return useQuery({
    queryKey: ["departments"],
    queryFn: () => listNamedRefs(container.departments),
  });
}

export function useEmploymentTypes() {
  return useQuery({
    queryKey: ["employment-types"],
    queryFn: () => listNamedRefs(container.employmentTypes),
  });
}

export function useCreateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createNamedRef(container.departments, name),
    meta: { action: "department.department.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useUpdateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateNamedRef(container.departments, id, name),
    meta: { action: "department.department.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useDeleteDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNamedRef(container.departments, id),
    meta: { action: "department.department.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["departments"] }),
  });
}

export function useCreateEmploymentType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createNamedRef(container.employmentTypes, name),
    meta: { action: "employment_type.employment_type.create" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employment-types"] }),
  });
}

export function useUpdateEmploymentType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateNamedRef(container.employmentTypes, id, name),
    meta: { action: "employment_type.employment_type.update" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employment-types"] }),
  });
}

export function useDeleteEmploymentType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNamedRef(container.employmentTypes, id),
    meta: { action: "employment_type.employment_type.delete" },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employment-types"] }),
  });
}
