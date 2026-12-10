export interface NewsletterService {
  subscribe(email: string): Promise<void>;
}
