export interface NewsletterService {
  subscribe(email: string, captchaToken: string): Promise<void>;
}
