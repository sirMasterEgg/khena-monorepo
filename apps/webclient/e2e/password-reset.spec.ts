import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

// Backend e2e memakai MAILER_DRIVER=outbox: setiap email jadi satu file JSON di folder ini.
const OUTBOX = resolve(__dirname, "../../backend/.mail-outbox");

/** Email terbaru untuk alamat tertentu (nama file diawali timestamp ISO, jadi urut leksikal). */
function latestMailTo(email: string): { subject: string; text: string } | null {
  let files: string[];
  try {
    files = readdirSync(OUTBOX).sort().reverse();
  } catch {
    return null;
  }
  for (const file of files) {
    const mail = JSON.parse(readFileSync(join(OUTBOX, file), "utf8")) as {
      to: string;
      subject: string;
      text: string;
    };
    if (mail.to === email) return mail;
  }
  return null;
}

test("lupa password: minta tautan, buka dari email, set password baru, masuk lagi", async ({
  page,
}) => {
  const user = { name: "Citra Lupa", password: "abcd1234", ...uniqueIdentity("citra") };
  await signUp(page, user);
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByText("Signed out.")).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByRole("button", { name: "Send Reset Link" }).click();
  await expect(
    page.getByText("If that email is registered, we've sent a reset link."),
  ).toBeVisible();

  await expect
    .poll(() => latestMailTo(user.email)?.subject, { timeout: 15_000 })
    .toBe("Reset your Khena password");
  const link = /https?:\/\/\S+/.exec(latestMailTo(user.email)?.text ?? "")?.[0];
  expect(link).toBeTruthy();

  // Tautan menuju backend, yang mengalihkan ke /reset-password?token=... di webclient.
  await page.goto(link ?? "");
  await expect(page).toHaveURL(/\/reset-password\?token=/);
  await page.getByLabel("New Password").fill("baru12345");
  await page.getByLabel("Confirm Password").fill("baru12345");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText("Password updated.")).toBeVisible();

  // Setelah reset, app kembali ke "/" dan drawer akun terbuka sendiri. Password lama ditolak,
  // password baru diterima. Tunggu form reset benar-benar hilang (navigasi rute selesai) agar
  // label "Password" hanya cocok dengan form drawer.
  await expect(page.getByLabel("New Password")).toHaveCount(0);
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Invalid login")).toBeVisible();
  await page.getByLabel("Password").fill("baru12345");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Signed in successfully.")).toBeVisible();
});

test("email tidak terdaftar: pesan sama dan tidak ada email terkirim", async ({ page }) => {
  const stranger = uniqueIdentity("asing").email;
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill(stranger);
  await page.getByRole("button", { name: "Send Reset Link" }).click();
  await expect(
    page.getByText("If that email is registered, we've sent a reset link."),
  ).toBeVisible();
  expect(latestMailTo(stranger)).toBeNull();
});

test("tautan reset tidak valid menampilkan ajakan minta tautan baru", async ({ page }) => {
  await page.goto("/reset-password?error=INVALID_TOKEN");
  await expect(page.getByText("This reset link is invalid or has expired.")).toBeVisible();
  await page.getByRole("link", { name: "REQUEST A NEW LINK" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});

test("password baru yang lemah ditolak di form", async ({ page }) => {
  await page.goto("/reset-password?token=apapun");
  await page.getByLabel("New Password").fill("hanyahuruf");
  await page.getByLabel("Confirm Password").fill("hanyahuruf");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText(/contain a letter and a number/)).toBeVisible();
});
