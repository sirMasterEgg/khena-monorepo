import type { JobStatus } from "@khena/shared";

export interface NamedRef {
  id: string;
  name: string;
}

export interface Job {
  id: string;
  title: string;
  slug: string;
  department: NamedRef;
  employmentType: NamedRef;
  location: string;
  status: JobStatus;
  roleDescription: string;
  requirements: string;
  benefits: string | null;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

/** Hanya lowongan `open` yang boleh dilihat dan dilamar pengunjung. */
export function isOpenForApplications(job: Pick<Job, "status">): boolean {
  return job.status === "open";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `:idOrSlug` di URL publik: uuid dicari sebagai id, selain itu sebagai slug. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
