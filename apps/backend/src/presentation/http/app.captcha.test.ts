import { describe, expect, it } from "bun:test";
import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { createTestContainer } from "../../../tests/helpers/test-container";
import { CaptchaFailedError, CaptchaUnavailableError } from "../../domain/shared/errors";
import { createAdminAuth } from "../../infrastructure/auth/admin-auth";
import { createUserAuth } from "../../infrastructure/auth/user-auth";
import type { Db } from "../../infrastructure/db/client";
import { createApp } from "./app";

const email = "bot@example.com";
const applicant = { name: "Bot", email, phone: "081234567890" };

/** Body harus lolos validasi skema: captcha diperiksa sesudahnya. */
const PUBLIC_ENDPOINTS: { path: string; json?: unknown; form?: Record<string, string> }[] = [
  { path: "/newsletter/subscribe", json: { email } },
  {
    path: "/leads",
    json: {
      firstName: "Bot",
      lastName: "Uji",
      email,
      country: "Indonesia",
      industry: "Interior",
      marketingConsent: false,
      privacyConsent: true,
    },
  },
  { path: "/inquiries", form: { ...applicant, subject: "Halo", message: "Halo" } },
  { path: "/careers/apply", form: applicant },
  {
    path: "/checkout",
    json: {
      ...applicant,
      address: "Jl. Mawar 1",
      city: "Bandung",
      province: "Jawa Barat",
      postalCode: "40115",
      items: [{ sku: "KURSI-001-BLK", quantity: 1 }],
    },
  },
];

function post(endpoint: (typeof PUBLIC_ENDPOINTS)[number], token?: string): Request {
  const headers = new Headers(token ? { [CAPTCHA_TOKEN_HEADER]: token } : {});
  let body: FormData | string;
  if (endpoint.form) {
    const form = new FormData();
    for (const [key, value] of Object.entries(endpoint.form)) form.set(key, value);
    body = form;
  } else {
    headers.set("content-type", "application/json");
    body = JSON.stringify(endpoint.json);
  }
  return new Request(`http://localhost/api${endpoint.path}`, { method: "POST", headers, body });
}

describe("captcha di endpoint publik", () => {
  for (const endpoint of PUBLIC_ENDPOINTS) {
    it(`${endpoint.path}: token diteruskan; ditolak → 403; layanan mati → 503`, async () => {
      const container = createTestContainer();
      const app = createApp(container);
      const { captcha } = container.fakes;

      captcha.error = new CaptchaFailedError();
      const failed = await app.handle(post(endpoint, "token-uji"));
      expect(failed.status).toBe(403);
      expect(await failed.json()).toMatchObject({ error: { code: "CAPTCHA_FAILED" } });
      expect(captcha.tokens).toEqual(["token-uji"]);

      captcha.error = new CaptchaUnavailableError();
      const unavailable = await app.handle(post(endpoint));
      expect(unavailable.status).toBe(503);
      expect(await unavailable.json()).toMatchObject({ error: { code: "CAPTCHA_UNAVAILABLE" } });
      expect(captcha.tokens).toEqual(["token-uji", null]);
    });
  }

  it("preflight CORS mengizinkan header token", async () => {
    const container = createTestContainer();
    const res = await createApp(container).handle(
      new Request("http://localhost/api/newsletter/subscribe", {
        method: "OPTIONS",
        headers: {
          origin: container.config.appPublicUrl,
          "access-control-request-method": "POST",
          "access-control-request-headers": CAPTCHA_TOKEN_HEADER,
        },
      }),
    );
    expect(res.headers.get("access-control-allow-headers")).toContain(CAPTCHA_TOKEN_HEADER);
  });
});

describe("captcha di auth user dan admin", () => {
  // Database tidak boleh tersentuh: captcha menolak lebih dulu.
  const db = {} as Db;
  const password = "abcd1234";

  function setup(scope: "user" | "admin") {
    const container = createTestContainer();
    const { captcha } = container.fakes;
    const { config, logger } = container;
    const auth =
      scope === "admin"
        ? createAdminAuth({
            db,
            config,
            captcha,
            hasher: {} as Parameters<typeof createAdminAuth>[0]["hasher"],
          })
        : createUserAuth({
            db,
            config,
            logger,
            captcha,
            policy: {} as Parameters<typeof createUserAuth>[0]["policy"],
            mailer: {} as Parameters<typeof createUserAuth>[0]["mailer"],
          });
    const send = (path: string, body: unknown) =>
      auth.handler(
        new Request(`${config.auth.baseUrl}/api${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: scope === "admin" ? config.adminAppUrl : config.appPublicUrl,
            [CAPTCHA_TOKEN_HEADER]: "token-uji",
          },
          body: JSON.stringify(body),
        }),
      );
    return { captcha, send };
  }

  for (const [scope, path, body] of [
    ["user", "/auth/sign-in/email", { email, password }],
    ["user", "/auth/sign-up/email", { name: "Bot", email, phone: "081234567890", password }],
    ["user", "/auth/request-password-reset", { email }],
    ["admin", "/admin/auth/sign-in/email", { email, password }],
  ] as const) {
    it(`${path}: ditolak → 403, layanan mati → 503, kode ada di body`, async () => {
      const { captcha, send } = setup(scope);
      captcha.error = new CaptchaFailedError();
      const failed = await send(path, body);
      expect(failed.status).toBe(403);
      expect(await failed.json()).toMatchObject({ code: "CAPTCHA_FAILED" });
      captcha.error = new CaptchaUnavailableError();
      const unavailable = await send(path, body);
      expect(unavailable.status).toBe(503);
      expect(await unavailable.json()).toMatchObject({ code: "CAPTCHA_UNAVAILABLE" });
      expect(captcha.tokens).toEqual(["token-uji", "token-uji"]);
    });
  }
});
