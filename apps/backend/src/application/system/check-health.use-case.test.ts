import { describe, expect, it } from "bun:test";
import { CheckHealthUseCase } from "./check-health.use-case";

describe("CheckHealthUseCase", () => {
  it("mengembalikan ok kalau database merespons", async () => {
    const useCase = new CheckHealthUseCase({ database: { ping: async () => true } });
    expect(await useCase.execute()).toEqual({ status: "ok", database: true });
  });

  it("mengembalikan degraded kalau database tidak merespons", async () => {
    const useCase = new CheckHealthUseCase({ database: { ping: async () => false } });
    expect(await useCase.execute()).toEqual({ status: "degraded", database: false });
  });
});
