import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const TURNSTILE = "https://challenges.cloudflare.com/**";

test("API menolak newsletter dan auth tanpa token captcha", async ({ request }) => {
  const { email, phone } = uniqueIdentity("bot");
  const attempts: [string, unknown][] = [
    ["/newsletter/subscribe", { email }],
    ["/auth/sign-in/email", { email, password: "abcd1234" }],
    ["/auth/sign-up/email", { name: "Bot", email, phone, password: "abcd1234" }],
    ["/auth/request-password-reset", { email, redirectTo: "http://localhost:3100/reset-password" }],
  ];
  for (const [path, data] of attempts) {
    const response = await request.post(`${API}${path}`, { data });
    expect(response.status(), path).toBe(403);
    expect(JSON.stringify(await response.json()), path).toContain("CAPTCHA_FAILED");
  }
});

test("newsletter: script Turnstile baru dimuat saat form dipakai, dua kiriman memakai dua token", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/turnstile/v0/api.js")) scripts.push(r.url());
  });
  await page.goto("/about");
  await page.waitForLoadState("networkidle");
  expect(scripts).toHaveLength(0);
  for (let i = 0; i < 2; i++) {
    await page.getByLabel("Email address", { exact: true }).fill(uniqueIdentity("news").email);
    const sent = page.waitForRequest(
      (r) => r.url().endsWith("/newsletter/subscribe") && r.method() === "POST",
    );
    const done = page.waitForResponse(
      (r) => r.url().endsWith("/newsletter/subscribe") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Subscribe" }).click();
    expect((await sent).headers()["x-captcha-response"]).toBeTruthy();
    expect((await done).status()).toBe(200);
    await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("");
  }
  expect(scripts).toHaveLength(1);
});

test("script Turnstile diblokir: pesan jelas, request tidak dikirim, bisa dicoba lagi", async ({
  page,
}) => {
  await page.route(TURNSTILE, (route) => route.abort());
  let sent = 0;
  page.on("request", (r) => {
    if (r.url().includes("/auth/sign-in")) sent++;
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByLabel("Email", { exact: true }).fill("tidak.ada@example.com");
  await page.getByLabel("Password").fill("abcd1234");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText(/security check is unavailable/)).toBeVisible();
  expect(sent).toBe(0);
  await page.unroute(TURNSTILE);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText(/Invalid login/)).toBeVisible({ timeout: 15_000 });
});

test("challenge diblokir setelah script termuat: form tidak menggantung", async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/cdn-cgi/**", (route) => route.abort());
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email address", { exact: true }).fill(uniqueIdentity("blok").email);
  await page.getByRole("button", { name: "Subscribe" }).click();
  await expect(page.getByText(/security check is unavailable/)).toBeVisible({ timeout: 20_000 });
});
