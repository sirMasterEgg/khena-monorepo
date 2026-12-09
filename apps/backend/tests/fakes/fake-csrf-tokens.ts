import type { CsrfTokens } from "../../src/application/ports/csrf-token.port";

export class FakeCsrfTokens implements CsrfTokens {
  issue(sessionId: string) {
    return `csrf-for-${sessionId}`;
  }

  verify(token: string, sessionId: string) {
    return token === this.issue(sessionId);
  }
}
