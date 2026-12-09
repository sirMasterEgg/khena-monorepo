import { describe, expect, it } from "bun:test";
import { FakeCsrfTokens } from "../../../tests/fakes/fake-csrf-tokens";
import type { CurrentAdmin } from "./current-admin";
import { GetMeUseCase } from "./get-me.use-case";
import { IssueCsrfTokenUseCase } from "./issue-csrf-token.use-case";

describe("GetMeUseCase", () => {
  it("memetakan admin yang login ke MeDto tanpa data audit atau authUserId", async () => {
    const current: CurrentAdmin = {
      sessionId: "s-1",
      permissions: ["product.read"],
      administrator: {
        id: "a-1",
        name: "Budi",
        email: "budi@khena.local",
        roleId: "r-1",
        authUserId: "login-1",
        role: { id: "r-1", name: "Staf" },
        audit: {
          createdAt: new Date(),
          createdBy: "system",
          updatedAt: new Date(),
          updatedBy: "system",
        },
      },
    };
    expect(await new GetMeUseCase().execute({ current })).toEqual({
      id: "a-1",
      name: "Budi",
      email: "budi@khena.local",
      role: { id: "r-1", name: "Staf" },
      permissions: ["product.read"],
    });
  });
});

describe("IssueCsrfTokenUseCase", () => {
  it("menerbitkan token untuk id sesi yang diberikan", async () => {
    const useCase = new IssueCsrfTokenUseCase({ csrf: new FakeCsrfTokens() });
    expect(await useCase.execute({ sessionId: "s-9" })).toEqual({
      csrfToken: "csrf-for-s-9",
    });
  });
});
