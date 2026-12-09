import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { loadConfig } from "./env";

const BASE_ENV: Record<string, string> = {
  NODE_ENV: "development",
  DATABASE_URL: "postgres://khena:khena@localhost:5433/khena",
  APP_PUBLIC_URL: "http://localhost:3000",
  ADMIN_APP_URL: "http://localhost:5173",
  BETTER_AUTH_URL: "http://localhost:5000",
  BETTER_AUTH_SECRET: "u".repeat(32),
  ADMIN_BETTER_AUTH_SECRET: "a".repeat(32),
  CSRF_SECRET: "c".repeat(32),
  S3_ENDPOINT: "http://localhost:9010",
  S3_BUCKET: "khena-media",
  S3_ACCESS_KEY_ID: "minioadmin",
  S3_SECRET_ACCESS_KEY: "minioadmin",
  MEDIA_PUBLIC_BASE_URL: "http://localhost:9010/khena-media/",
};

const MANAGED_KEYS = [
  ...Object.keys(BASE_ENV),
  "LOG_LEVEL",
  "COOKIE_SECURE",
  "PORT",
  "TRUST_PROXY",
];
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(MANAGED_KEYS.map((key) => [key, process.env[key]]));
  for (const key of MANAGED_KEYS) delete process.env[key];
  Object.assign(process.env, BASE_ENV);
});

afterEach(() => {
  for (const key of MANAGED_KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("loadConfig", () => {
  it("membaca konfigurasi valid", () => {
    const config = loadConfig();
    expect(config.port).toBe(5000);
    expect(config.auth.cookieSecure).toBe(false);
    expect(config.auth.adminSecret).toBe("a".repeat(32));
  });

  it("membaca konfigurasi storage dan membuang trailing slash base URL", () => {
    const { storage } = loadConfig();
    expect(storage).toMatchObject({ bucket: "khena-media", region: "us-east-1" });
    expect(storage.publicBaseUrl).toBe("http://localhost:9010/khena-media");
  });

  it("menolak start kalau S3_BUCKET tidak ada", () => {
    delete process.env.S3_BUCKET;
    expect(() => loadConfig()).toThrow("Missing env: S3_BUCKET");
  });

  it("menolak start kalau ADMIN_BETTER_AUTH_SECRET tidak ada", () => {
    delete process.env.ADMIN_BETTER_AUTH_SECRET;
    expect(() => loadConfig()).toThrow("Missing env: ADMIN_BETTER_AUTH_SECRET");
  });

  it("menolak secret yang kurang dari 32 karakter", () => {
    process.env.CSRF_SECRET = "pendek";
    expect(() => loadConfig()).toThrow("CSRF_SECRET must be at least 32 characters");
  });

  it("menolak dua secret yang sama", () => {
    process.env.ADMIN_BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET;
    expect(() => loadConfig()).toThrow("must all be different");
  });

  it("menolak LOG_LEVEL=silent di production", () => {
    process.env.NODE_ENV = "production";
    process.env.LOG_LEVEL = "silent";
    expect(() => loadConfig()).toThrow("LOG_LEVEL=silent is not allowed in production");
  });

  it("menolak NODE_ENV=test yang memakai database non-test", () => {
    process.env.NODE_ENV = "test";
    expect(() => loadConfig()).toThrow("NODE_ENV=test must use the khena_test database");
  });

  it("mengaktifkan cookieSecure hanya kalau COOKIE_SECURE=true", () => {
    process.env.COOKIE_SECURE = "true";
    expect(loadConfig().auth.cookieSecure).toBe(true);
  });
});
