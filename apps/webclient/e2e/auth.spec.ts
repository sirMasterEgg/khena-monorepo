import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

test("daftar, keluar, masuk salah, masuk benar", async ({ page }) => {
  const user = { name: "Ani Pembeli", password: "abcd1234", ...uniqueIdentity("ani") };
  await signUp(page, user);

  await page.goto("/akun");
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page.getByRole("link", { name: "Masuk" }).first()).toBeVisible();

  await page.goto("/masuk");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("salah12345");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page.getByText("Email atau password salah")).toBeVisible();

  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page).toHaveURL(/\/akun$/);
  await expect(page.getByRole("heading", { name: "Akun" })).toBeVisible();
});

test("daftar dengan telepon yang sama menampilkan error di field telepon", async ({
  page,
  browser,
}) => {
  const first = { name: "Pertama", password: "abcd1234", ...uniqueIdentity("p1") };
  await signUp(page, first);

  const other = await (await browser.newContext()).newPage();
  await other.goto("/daftar");
  await other.getByLabel("Nama", { exact: true }).fill("Kedua");
  await other.getByLabel("Email").fill(uniqueIdentity("p2").email);
  await other.getByLabel("Telepon").fill(first.phone);
  await other.getByLabel("Password", { exact: true }).fill("abcd1234");
  await other.getByLabel("Konfirmasi password").fill("abcd1234");
  await other.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(other.getByText("Nomor telepon sudah terdaftar.")).toBeVisible();
});

test("/akun tanpa login diarahkan ke /masuk?next=/akun", async ({ page }) => {
  await page.goto("/akun");
  await expect(page).toHaveURL(/\/masuk\?next=(%2F|\/)akun$/);
});
