import type {
  CareerApplication,
  CareerApplicationService,
  CatalogueLeadSubmission,
  InquiryService,
  InquirySubmission,
  LeadService,
} from "../../application/ports/public-forms.port";
import type { HttpClient } from "../http/http-client";

/** `POST /careers/apply`, multipart. Field kosong tidak dikirim: lamaran spontan sah tanpa `jobId`. */
export class HttpCareerApplicationService implements CareerApplicationService {
  constructor(private readonly http: HttpClient) {}

  async submit(application: CareerApplication, captchaToken: string): Promise<void> {
    const form = new FormData();
    if (application.jobId) form.append("jobId", application.jobId);
    form.append("name", application.name);
    form.append("email", application.email);
    form.append("phone", application.phone);
    if (application.message) form.append("description", application.message);
    if (application.cv) form.append("cv", application.cv);
    await this.http.sendForm("/careers/apply", form, captchaToken);
  }
}

/** `POST /inquiries`, multipart dengan lampiran opsional. */
export class HttpInquiryService implements InquiryService {
  constructor(private readonly http: HttpClient) {}

  async submit(inquiry: InquirySubmission, captchaToken: string): Promise<void> {
    const form = new FormData();
    form.append("name", inquiry.name);
    form.append("email", inquiry.email);
    form.append("phone", inquiry.phone);
    form.append("subject", inquiry.subject);
    form.append("message", inquiry.message);
    if (inquiry.attachment) form.append("attachment", inquiry.attachment);
    await this.http.sendForm("/inquiries", form, captchaToken);
  }
}

/** `POST /leads` (permintaan katalog). */
export class HttpLeadService implements LeadService {
  constructor(private readonly http: HttpClient) {}

  async submit(lead: CatalogueLeadSubmission, captchaToken: string): Promise<void> {
    await this.http.sendData(
      "POST",
      "/leads",
      {
        ...lead,
        phone: lead.phone ? lead.phone : null,
      },
      { captchaToken },
    );
  }
}
