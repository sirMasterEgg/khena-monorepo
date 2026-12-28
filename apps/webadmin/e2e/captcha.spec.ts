import { expect, test } from "@playwright/test";
import { OWNER } from "./helpers/auth";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const TURNSTILE = "https://challenges.cloudflare.com/**";

test("API menolak login admin tanpa token captcha walaupun password benar", async ({ request }) => {
  const response = await request.post(`${API}/admin/auth/sign-in/email`, { data: OWNER });
  expect(response.status()).toBe(403);
  expect(await response.json()).toMatchObject({ code: "CAPTCHA_FAILED" });
});

test("script Turnstile diblokir: login tidak dikirim, pesan jelas, bisa dicoba lagi", async ({
  page,
}) => {
  await page.route(TURNSTILE, (route) => route.abort());
  let sent = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/admin/auth/sign-in/email")) sent++;
  });
  await page.goto("/sign-in");
  await page.getByLabel("Email Address").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/security check is unavailable/)).toBeVisible();
  expect(sent).toBe(0);

  await page.unroute(TURNSTILE);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("admin-name")).toHaveText("Super Admin", { timeout: 15_000 });
});
