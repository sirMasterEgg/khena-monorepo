import { describe, expect, it } from "bun:test";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import type { UseCase } from "../../application/shared/use-case";
import { NotFoundError } from "../../domain/shared/errors";
import { runAction } from "./run-action";

const ctx = { actor: { kind: "admin" as const, id: "a-1" }, requestId: "req-12345678" };

function useCase(execute: () => Promise<{ id: string }>): UseCase<void, { id: string }> {
  return { name: "test.entity.do", execute };
}

describe("runAction", () => {
  it("mencatat log info dengan outcome success dan entityId", async () => {
    const logger = new InMemoryLogger();
    const output = await runAction(
      logger,
      useCase(async () => ({ id: "e-1" })),
      undefined,
      ctx,
      {
        entityId: (o) => o.id,
      },
    );
    expect(output).toEqual({ id: "e-1" });
    const [entry] = logger.entries("action");
    expect(entry?.level).toBe("info");
    expect(entry?.fields).toMatchObject({
      action: "test.entity.do",
      actor: "admin:a-1",
      requestId: "req-12345678",
      outcome: "success",
      entityId: "e-1",
    });
    expect(typeof entry?.fields.durationMs).toBe("number");
  });

  it("mencatat warn untuk DomainError dan meneruskan error yang sama", async () => {
    const logger = new InMemoryLogger();
    const error = new NotFoundError("product not found");
    const promise = runAction(
      logger,
      useCase(async () => {
        throw error;
      }),
      undefined,
      ctx,
    );
    await expect(promise).rejects.toBe(error);
    const [entry] = logger.entries("action");
    expect(entry?.level).toBe("warn");
    expect(entry?.fields).toMatchObject({ outcome: "failure", errorCode: "NOT_FOUND" });
  });

  it("mencatat error INTERNAL_ERROR untuk error tak terduga dan meneruskannya", async () => {
    const logger = new InMemoryLogger();
    const error = new Error("boom");
    const promise = runAction(
      logger,
      useCase(async () => {
        throw error;
      }),
      undefined,
      ctx,
    );
    await expect(promise).rejects.toBe(error);
    const [entry] = logger.entries("action");
    expect(entry?.level).toBe("error");
    expect(entry?.fields).toMatchObject({
      outcome: "failure",
      errorCode: "INTERNAL_ERROR",
      err: error,
    });
  });
});
