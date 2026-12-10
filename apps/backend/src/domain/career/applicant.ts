import type { Attachment } from "./attachment";
import type { NamedRef } from "./job";

export interface Applicant {
  id: string;
  name: string;
  email: string;
  phone: string;
  description: string | null;
  /** Null untuk lamaran spontan atau lowongan yang sudah dihapus. */
  job: {
    id: string;
    title: string;
    department: NamedRef;
    employmentType: NamedRef;
  } | null;
  cv: Attachment | null;
  createdAt: Date;
}
