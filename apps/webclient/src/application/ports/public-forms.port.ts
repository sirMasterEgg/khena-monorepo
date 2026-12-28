export interface CareerApplication {
  /** UUID lowongan; kosong berarti lamaran spontan. */
  jobId?: string;
  name: string;
  email: string;
  phone: string;
  message?: string;
  cv?: File;
}

export interface CareerApplicationService {
  submit(application: CareerApplication, captchaToken: string): Promise<void>;
}

export interface InquirySubmission {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  attachment?: File;
}

export interface InquiryService {
  submit(inquiry: InquirySubmission, captchaToken: string): Promise<void>;
}

export interface CatalogueLeadSubmission {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  country: string;
  industry: string;
  marketingConsent: boolean;
  privacyConsent: boolean;
}

export interface LeadService {
  submit(lead: CatalogueLeadSubmission, captchaToken: string): Promise<void>;
}
