import type { NewsletterService } from "../../application/ports/newsletter-service.port";
import type { HttpClient } from "../http/http-client";

export class HttpNewsletterService implements NewsletterService {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async subscribe(email: string, captchaToken: string): Promise<void> {
    await this.http.sendData("POST", "/newsletter/subscribe", { email }, { captchaToken });
  }
}
