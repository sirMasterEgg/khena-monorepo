import { describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import { InMemoryLogger } from "../../../../tests/fakes/in-memory-logger";
import { ConflictError, NotFoundError, RateLimitedError } from "../../../domain/shared/errors";
import { errorHandlerPlugin } from "./error-handler.plugin";

function setup() {
  const logger = new InMemoryLogger();
  const app = new Elysia()
    .use(errorHandlerPlugin(logger))
    .get("/not-found", () => {
      throw new NotFoundError("product not found");
    })
    .get("/conflict", () => {
      throw new ConflictError("sku already exists", { field: "sku" });
    })
    .get("/limited", () => {
      throw new RateLimitedError();
    })
    .get("/pg-unique", () => {
      throw Object.assign(new Error("duplicate key"), { code: "23505" });
    })
    .get("/pg-unique-cause", () => {
      throw new Error("query failed", { cause: { code: "23505" } });
    })
    .get("/boom", () => {
      throw new Error("select * from secrets");
    });
  return { app, logger };
}

async function call(app: { handle(request: Request): Promise<Response> }, path: string) {
  const res = await app.handle(new Request(`http://localhost${path}`));
  return { status: res.status, body: await res.json() };
}

describe("errorHandlerPlugin", () => {
  it("menerjemahkan DomainError ke status dan envelope sesuai code", async () => {
    const { app } = setup();
    expect(await call(app, "/not-found")).toEqual({
      status: 404,
      body: { error: { code: "NOT_FOUND", message: "product not found", details: null } },
    });
    expect(await call(app, "/conflict")).toEqual({
      status: 409,
      body: {
        error: { code: "CONFLICT", message: "sku already exists", details: { field: "sku" } },
      },
    });
    expect((await call(app, "/limited")).status).toBe(429);
  });

  it("mengubah unique violation Postgres menjadi 409, juga yang ada di cause", async () => {
    const { app } = setup();
    for (const path of ["/pg-unique", "/pg-unique-cause"]) {
      expect(await call(app, path)).toEqual({
        status: 409,
        body: { error: { code: "CONFLICT", message: "data already exists", details: null } },
      });
    }
  });

  it("mengubah error tak terduga menjadi 500 tanpa membocorkan pesan asli, dan mencatatnya", async () => {
    const { app, logger } = setup();
    const result = await call(app, "/boom");
    expect(result).toEqual({
      status: 500,
      body: { error: { code: "INTERNAL_ERROR", message: "internal server error", details: null } },
    });
    const [entry] = logger.entries("error");
    expect(entry?.level).toBe("error");
    expect(entry?.message).toBe("unhandled error");
  });

  it("tidak menulis log error untuk error 4xx", async () => {
    const { app, logger } = setup();
    await call(app, "/not-found");
    await call(app, "/conflict");
    expect(logger.logged).toHaveLength(0);
  });
});
