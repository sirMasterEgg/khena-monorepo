/** Token CSRF signed double submit, terikat ke id sesi admin (OWASP). */
export interface CsrfTokens {
  issue(sessionId: string): string;
  verify(token: string, sessionId: string): boolean;
}
