import { expect, type Page, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const APP_URL = `http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`;
// better-auth menolak request ber-cookie yang Origin-nya tidak ada di trustedOrigins.
const headers = { origin: APP_URL, "X-Captcha-Response": "XXXX.DUMMY.TOKEN.XXXX" };

/**
 * Mengisi dan mengirim section Change Password. `exact` wajib untuk "New Password": tanpa itu label
 * "Confirm New Password" ikut cocok.
 */
async function submitChange(
  page: Page,
  values: { current: string; next: string; confirm?: string },
) {
  await page.getByLabel("Current Password").fill(values.current);
  await page.getByLabel("New Password", { exact: true }).fill(values.next);
  await page.getByLabel("Confirm New Password").fill(values.confirm ?? values.next);
  await page.getByRole("button", { name: "Update Password" }).click();
}

async function openAccount(page: Page, name: string) {
  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("API menolak password baru yang tidak memuat huruf dan angka", async ({ page, request }) => {
  const user = { name: "Gita Aturan", password: "abcd1234", ...uniqueIdentity("gita") };
  await signUp(page, user);

  // Memakai cookie sesi dari context halaman: langsung ke API, melewati validasi form.
  const response = await page.context().request.post(`${API}/auth/change-password`, {
    data: { currentPassword: user.password, newPassword: "hanyahuruf", revokeOtherSessions: true },
    headers,
  });
  expect(response.status()).toBe(400);
  expect(((await response.json()) as { message: string }).message).toBe(
    "password must be 8-128 characters and contain letters and numbers",
  );

  const signIn = await request.post(`${API}/auth/sign-in/email`, {
    data: { email: user.email, password: user.password },
    headers,
  });
  expect(signIn.status()).toBe(200);
});

test("ganti password: form dikosongkan, password lama ditolak, password baru dipakai masuk", async ({
  page,
}) => {
  const user = { name: "Hana Ganti", password: "abcd1234", ...uniqueIdentity("hana") };
  await signUp(page, user);
  await openAccount(page, user.name);

  await submitChange(page, { current: user.password, next: "baru12345" });
  await expect(page.getByText("Password updated.")).toBeVisible();
  await expect(page.getByLabel("Current Password")).toHaveValue("");
  await expect(page.getByLabel("New Password", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Confirm New Password")).toHaveValue("");

  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByText("Signed out.")).toBeVisible();
  // Masuk lagi dari "/" lewat drawer, supaya label "Password" tidak bentrok dengan field section.
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Invalid login")).toBeVisible();
  await page.getByLabel("Password").fill("baru12345");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Signed in successfully.")).toBeVisible();
});

test("ganti password mencabut sesi di perangkat lain, perangkat ini tetap masuk", async ({
  page,
  browser,
}) => {
  const user = { name: "Indra Sesi", password: "abcd1234", ...uniqueIdentity("indra") };
  await signUp(page, user);

  const context = await browser.newContext();
  const signIn = await context.request.post(`${API}/auth/sign-in/email`, {
    data: { email: user.email, password: user.password },
    headers,
  });
  expect(signIn.status()).toBe(200);
  const other = await context.newPage();
  await openAccount(other, user.name);

  await openAccount(page, user.name);
  await submitChange(page, { current: user.password, next: "baru12345" });
  await expect(page.getByText("Password updated.")).toBeVisible();

  await other.goto("/account");
  await expect(other.getByRole("heading", { name: "Sign in to continue" })).toBeVisible();
  await context.close();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: user.name })).toBeVisible();
});

test("current password salah: pesan tampil dan isian tidak dikosongkan", async ({ page }) => {
  const user = { name: "Joko Salah", password: "abcd1234", ...uniqueIdentity("joko") };
  await signUp(page, user);
  await openAccount(page, user.name);

  await submitChange(page, { current: "salah12345", next: "baru12345" });
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByLabel("New Password", { exact: true })).toHaveValue("baru12345");
});

test("validasi client: konfirmasi beda dan password lemah tidak dikirim ke server", async ({
  page,
}) => {
  const user = { name: "Kiki Valid", password: "abcd1234", ...uniqueIdentity("kiki") };
  await signUp(page, user);
  await openAccount(page, user.name);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/auth/change-password")) requests.push(request.url());
  });

  await submitChange(page, { current: user.password, next: "baru12345", confirm: "baru54321" });
  await expect(page.getByText("Passwords do not match")).toBeVisible();

  await submitChange(page, { current: user.password, next: "hanyahuruf" });
  await expect(
    page.getByText("password must be at least 8 characters and contain a letter and a number"),
  ).toBeVisible();
  await expect(page.getByText("Passwords do not match")).toHaveCount(0);
  expect(requests).toEqual([]);
});
