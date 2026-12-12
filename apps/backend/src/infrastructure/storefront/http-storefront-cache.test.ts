import { describe, expect, it } from "bun:test";
import { fakeFetch } from "../../../tests/fakes/fake-fetch";
import { InMemoryLogger } from "../../../tests/fakes/in-memory-logger";
import { HttpStorefrontCache } from "./http-storefront-cache";
import { NoopStorefrontCache } from "./noop-storefront-cache";

const URL_REVALIDATE = "http://localhost:3000/api/revalidate";
const SECRET = "s".repeat(32);

/** Request dikirim di latar belakang; tunggu satu putaran event loop. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(response: Response | Error) {
  const logger = new InMemoryLogger();
  const { calls, fetchFn } = fakeFetch(response);
  const cache = new HttpStorefrontCache({ url: URL_REVALIDATE, secret: SECRET, logger, fetchFn });
  return { cache, calls, logger };
}

describe("HttpStorefrontCache", () => {
  it("mengirim POST dengan header secret dan menggabungkan tag per tick", async () => {
    const { cache, calls, logger } = setup(Response.json({ ok: true }));
    cache.invalidate(["products", "collections"]);
    cache.invalidate(["collections", "navigation"]);
    expect(calls).toHaveLength(0);
    await settle();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(URL_REVALIDATE);
    expect(calls[0]?.init.method).toBe("POST");
    expect(new Headers(calls[0]?.init.headers).get("x-revalidate-secret")).toBe(SECRET);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      tags: ["products", "collections", "navigation"],
    });
    expect(logger.logged).toHaveLength(0);
  });

  it("request berikutnya tidak membawa tag yang sudah terkirim", async () => {
    const { cache, calls } = setup(Response.json({ ok: true }));
    cache.invalidate(["products"]);
    await settle();
    cache.invalidate(["careers"]);
    await settle();
    expect(calls.map((call) => String(call.init.body))).toEqual([
      '{"tags":["products"]}',
      '{"tags":["careers"]}',
    ]);
  });

  it("tidak mengirim apa pun untuk daftar tag kosong", async () => {
    const { cache, calls } = setup(Response.json({ ok: true }));
    cache.invalidate([]);
    await settle();
    expect(calls).toHaveLength(0);
  });

  it("error jaringan tidak melempar, hanya mencatat warn tanpa secret", async () => {
    const { cache, logger } = setup(new Error("ECONNREFUSED"));
    expect(() => cache.invalidate(["products"])).not.toThrow();
    await settle();
    expect(logger.logged).toEqual([
      {
        level: "warn",
        fields: { type: "system", event: "storefront.revalidate_failed", status: null },
        message: "storefront revalidation failed",
      },
    ]);
    expect(JSON.stringify(logger.logged)).not.toContain(SECRET);
  });

  it("status bukan 2xx dicatat beserta statusnya", async () => {
    const { cache, logger } = setup(Response.json({ ok: false }, { status: 401 }));
    cache.invalidate(["products"]);
    await settle();
    expect(logger.entries("system")[0]?.fields.status).toBe(401);
  });
});

describe("NoopStorefrontCache", () => {
  it("mencatat satu log info saat dibuat dan tidak melakukan apa pun", () => {
    const logger = new InMemoryLogger();
    const cache = new NoopStorefrontCache(logger);
    cache.invalidate();
    cache.invalidate();
    expect(logger.logged.map((entry) => entry.level)).toEqual(["info"]);
  });
});
