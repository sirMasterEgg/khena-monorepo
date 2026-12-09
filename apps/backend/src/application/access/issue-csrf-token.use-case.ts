import type { CsrfTokenDto } from "@khena/shared";
import type { CsrfTokens } from "../ports/csrf-token.port";
import type { UseCase } from "../shared/use-case";

export class IssueCsrfTokenUseCase implements UseCase<{ sessionId: string }, CsrfTokenDto> {
  readonly name = "access.csrf.issue";

  constructor(private readonly deps: { csrf: CsrfTokens }) {}

  async execute(input: { sessionId: string }): Promise<CsrfTokenDto> {
    return { csrfToken: this.deps.csrf.issue(input.sessionId) };
  }
}
