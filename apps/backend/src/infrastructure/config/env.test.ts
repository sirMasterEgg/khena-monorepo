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
  SHIPPING_PROVIDER: "fake",
  SHIPPING_ORIGIN_POSTAL_CODE: "40111",
  PAYMENT_PROVIDER: "fake",
  MIDTRANS_SERVER_KEY: "test-server-key",
  MIDTRANS_FINISH_REDIRECT_URL: "http://localhost:3000/checkout/selesai",
  MAIL_FROM: "Khena <no-reply@khena.test>",
  STOREFRONT_REVALIDATE_URL: "http://localhost:3000/api/revalidate",
  STOREFRONT_REVALIDATE_SECRET: "r".repeat(32),
};

const MANAGED_KEYS = [
  ...Object.keys(BASE_ENV),
  "LOG_LEVEL",
  "COOKIE_SECURE",
  "COOKIE_SAME_SITE",
  "PORT",
  "TRUST_PROXY",
  "MAILER_DRIVER",
  "MAIL_OUTBOX_DIR",
  "MAIL_TIMEOUT_MS",
  "RESEND_API_KEY",
  "MAILTRAP_API_TOKEN",
  "MAILTRAP_MODE",
  "MAILTRAP_INBOX_ID",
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
    expect(storage.maxDirectUploadBytes).toBe(10_485_760);
    expect(storage.maxMultipartUploadBytes).toBe(524_288_000);
  });

  it("membaca konfigurasi pengiriman dan pembayaran", () => {
    const config = loadConfig();
    expect(config.shipping).toMatchObject({
      provider: "fake",
      originPostalCode: "40111",
      biteshipBaseUrl: "https://api.biteship.com",
    });
    expect(config.payment).toMatchObject({
      provider: "fake",
      midtransServerKey: "test-server-key",
      midtransIsProduction: false,
    });
  });

  it("menolak provider fake di production", () => {
    process.env.NODE_ENV = "production";
    expect(() => loadConfig()).toThrow("must not be fake in production");
    process.env.SHIPPING_PROVIDER = "biteship";
    process.env.BITESHIP_API_KEY = "key";
    expect(() => loadConfig()).toThrow("must not be fake in production");
  });

  it("provider biteship wajib BITESHIP_API_KEY", () => {
    process.env.SHIPPING_PROVIDER = "biteship";
    process.env.BITESHIP_API_KEY = "";
    expect(() => loadConfig()).toThrow("BITESHIP_API_KEY");
    process.env.BITESHIP_API_KEY = "key";
    expect(loadConfig().shipping.provider).toBe("biteship");
  });

  it("MIDTRANS_SERVER_KEY selalu wajib, juga untuk provider fake", () => {
    delete process.env.MIDTRANS_SERVER_KEY;
    expect(() => loadConfig()).toThrow("Missing env: MIDTRANS_SERVER_KEY");
  });

  it("kode pos asal wajib 5 digit", () => {
    process.env.SHIPPING_ORIGIN_POSTAL_CODE = "4011";
    expect(() => loadConfig()).toThrow("SHIPPING_ORIGIN_POSTAL_CODE must be 5 digits");
    delete process.env.SHIPPING_ORIGIN_POSTAL_CODE;
    expect(() => loadConfig()).toThrow("Missing env: SHIPPING_ORIGIN_POSTAL_CODE");
  });

  it("menolak provider yang tidak dikenal", () => {
    process.env.PAYMENT_PROVIDER = "xendit";
    expect(() => loadConfig()).toThrow("Invalid env PAYMENT_PROVIDER");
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

  it("memakai cookie SameSite=lax kalau COOKIE_SAME_SITE kosong", () => {
    expect(loadConfig().auth.cookieSameSite).toBe("lax");
  });

  it("menerima COOKIE_SAME_SITE=none bersama COOKIE_SECURE=true", () => {
    process.env.COOKIE_SAME_SITE = "none";
    process.env.COOKIE_SECURE = "true";
    expect(loadConfig().auth.cookieSameSite).toBe("none");
  });

  it("menolak COOKIE_SAME_SITE=none tanpa COOKIE_SECURE=true", () => {
    process.env.COOKIE_SAME_SITE = "none";
    expect(() => loadConfig()).toThrow("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true");
  });

  it("menolak nilai COOKIE_SAME_SITE yang tidak dikenal", () => {
    process.env.COOKIE_SAME_SITE = "strict";
    expect(() => loadConfig()).toThrow("Invalid env COOKIE_SAME_SITE");
  });
});

describe("loadConfig: email", () => {
  /** Env lain yang diwajibkan production, supaya yang gagal hanya aturan email. */
  function useProduction() {
    process.env.NODE_ENV = "production";
    process.env.SHIPPING_PROVIDER = "biteship";
    process.env.BITESHIP_API_KEY = "key";
    process.env.PAYMENT_PROVIDER = "midtrans";
  }

  function useTest() {
    process.env.NODE_ENV = "test";
    process.env.DATABASE_URL = "postgres://khena:khena@localhost:5433/khena_test";
  }

  it("default console di development, tanpa kunci penyedia", () => {
    expect(loadConfig().mail).toEqual({
      driver: "console",
      from: "Khena <no-reply@khena.test>",
      outboxDir: "./.mail-outbox",
      timeoutMs: 10_000,
    });
  });

  it("default outbox di test", () => {
    useTest();
    expect(loadConfig().mail.driver).toBe("outbox");
  });

  it("MAILER_DRIVER kosong dianggap tidak diisi", () => {
    process.env.MAILER_DRIVER = "";
    expect(loadConfig().mail.driver).toBe("console");
  });

  it("production wajib mengisi MAILER_DRIVER", () => {
    useProduction();
    expect(() => loadConfig()).toThrow(
      "Missing env: MAILER_DRIVER (required when NODE_ENV=production)",
    );
  });

  it("menolak console di test dan production", () => {
    process.env.MAILER_DRIVER = "console";
    useTest();
    expect(() => loadConfig()).toThrow("MAILER_DRIVER=console is not allowed when NODE_ENV=test");
    useProduction();
    expect(() => loadConfig()).toThrow(
      "MAILER_DRIVER=console is not allowed when NODE_ENV=production",
    );
  });

  it("outbox boleh di development, ditolak di production", () => {
    process.env.MAILER_DRIVER = "outbox";
    expect(loadConfig().mail.driver).toBe("outbox");
    useProduction();
    expect(() => loadConfig()).toThrow(
      "MAILER_DRIVER=outbox is not allowed when NODE_ENV=production",
    );
  });

  it("menolak driver yang tidak dikenal", () => {
    process.env.MAILER_DRIVER = "smtp";
    expect(() => loadConfig()).toThrow("Invalid env MAILER_DRIVER");
  });

  it("driver resend wajib RESEND_API_KEY dan boleh di production", () => {
    useProduction();
    process.env.MAILER_DRIVER = "resend";
    expect(() => loadConfig()).toThrow(
      "Missing env: RESEND_API_KEY (required when MAILER_DRIVER=resend)",
    );
    process.env.RESEND_API_KEY = "re_kunci";
    expect(loadConfig().mail).toMatchObject({ driver: "resend", resend: { apiKey: "re_kunci" } });
  });

  it("driver mailtrap wajib MAILTRAP_API_TOKEN, mode default sending", () => {
    useProduction();
    process.env.MAILER_DRIVER = "mailtrap";
    expect(() => loadConfig()).toThrow(
      "Missing env: MAILTRAP_API_TOKEN (required when MAILER_DRIVER=mailtrap)",
    );
    process.env.MAILTRAP_API_TOKEN = "token";
    expect(loadConfig().mail.mailtrap).toEqual({ apiToken: "token", mode: "sending" });
  });

  it("mailtrap mode sandbox wajib MAILTRAP_INBOX_ID", () => {
    process.env.MAILER_DRIVER = "mailtrap";
    process.env.MAILTRAP_API_TOKEN = "token";
    process.env.MAILTRAP_MODE = "sandbox";
    expect(() => loadConfig()).toThrow(
      "Missing env: MAILTRAP_INBOX_ID (required when MAILTRAP_MODE=sandbox)",
    );
    process.env.MAILTRAP_INBOX_ID = "12345";
    expect(loadConfig().mail.mailtrap).toEqual({
      apiToken: "token",
      mode: "sandbox",
      inboxId: "12345",
    });
  });

  it("menolak MAILTRAP_MODE yang tidak dikenal", () => {
    process.env.MAILER_DRIVER = "mailtrap";
    process.env.MAILTRAP_API_TOKEN = "token";
    process.env.MAILTRAP_MODE = "kirim";
    expect(() => loadConfig()).toThrow("Invalid env MAILTRAP_MODE");
  });

  it("MAIL_TIMEOUT_MS harus integer positif", () => {
    process.env.MAIL_TIMEOUT_MS = "2500";
    expect(loadConfig().mail.timeoutMs).toBe(2500);
    process.env.MAIL_TIMEOUT_MS = "0";
    expect(() => loadConfig()).toThrow("MAIL_TIMEOUT_MS must be a positive integer");
  });

  it("MAIL_FROM wajib ada dan formatnya benar", () => {
    process.env.MAIL_FROM = "Khena";
    expect(() => loadConfig()).toThrow("Invalid MAIL_FROM");
    delete process.env.MAIL_FROM;
    expect(() => loadConfig()).toThrow("Missing env: MAIL_FROM");
  });
});

describe("loadConfig revalidasi storefront", () => {
  it("membaca URL dan secret", () => {
    expect(loadConfig().storefrontCache).toEqual({
      url: "http://localhost:3000/api/revalidate",
      secret: "r".repeat(32),
    });
  });

  it("boleh kosong di development", () => {
    delete process.env.STOREFRONT_REVALIDATE_URL;
    delete process.env.STOREFRONT_REVALIDATE_SECRET;
    expect(loadConfig().storefrontCache).toBeUndefined();
  });

  it("production wajib URL dan secret", () => {
    Object.assign(process.env, {
      NODE_ENV: "production",
      SHIPPING_PROVIDER: "biteship",
      BITESHIP_API_KEY: "key",
      PAYMENT_PROVIDER: "midtrans",
      MAILER_DRIVER: "resend",
      RESEND_API_KEY: "re_test",
    });
    expect(loadConfig().storefrontCache).toBeDefined();
    delete process.env.STOREFRONT_REVALIDATE_SECRET;
    expect(() => loadConfig()).toThrow("STOREFRONT_REVALIDATE_SECRET");
    delete process.env.STOREFRONT_REVALIDATE_URL;
    expect(() => loadConfig()).toThrow("STOREFRONT_REVALIDATE_URL");
  });

  it("menolak URL tidak valid dan secret pendek", () => {
    process.env.STOREFRONT_REVALIDATE_URL = "bukan url";
    expect(() => loadConfig()).toThrow("STOREFRONT_REVALIDATE_URL must be a valid URL");
    process.env.STOREFRONT_REVALIDATE_URL = "http://localhost:3000/api/revalidate";
    process.env.STOREFRONT_REVALIDATE_SECRET = "pendek";
    expect(() => loadConfig()).toThrow("at least 32 characters");
  });
});
