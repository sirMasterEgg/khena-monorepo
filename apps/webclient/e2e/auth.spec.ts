import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

test("daftar, keluar, masuk salah, masuk benar", async ({ page }) => {
  const user = { name: "Ani Pembeli", password: "abcd1234", ...uniqueIdentity("ani") };
  await signUp(page, user);

  // Drawer sudah tertutup setelah daftar; buka lagi untuk keluar.
  await page.getByRole("button", { name: "Account" }).click();
  await expect(page.getByText(user.email)).toBeVisible();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByText("Signed out.")).toBeVisible();

  await page.getByRole("button", { name: "Account" }).click();
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password").fill("salah12345");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(
    page.getByText("Invalid login — check your email and password and try again."),
  ).toBeVisible();

  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByText("Signed in successfully.")).toBeVisible();
});

test("daftar dengan telepon yang sama menampilkan pesan di drawer", async ({ page, browser }) => {
  const first = { name: "Pertama", password: "abcd1234", ...uniqueIdentity("p1") };
  await signUp(page, first);

  const other = await (await browser.newContext()).newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Account" }).click();
  await other.getByRole("button", { name: "Create an account" }).click();
  await other.getByLabel("Full Name").fill("Kedua");
  await other.getByLabel("Email", { exact: true }).fill(uniqueIdentity("p2").email);
  await other.getByLabel("Phone").fill(first.phone);
  await other.getByLabel("Password").fill("abcd1234");
  await other.getByRole("button", { name: "Create Account" }).click();
  await expect(other.getByText("This phone number is already registered.")).toBeVisible();
});

test("/account tanpa login meminta sign in dan membuka drawer", async ({ page }) => {
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Sign in to continue" })).toBeVisible();
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Khena" })).toBeVisible();
});

test("tab Orders di /account dan ubah profil", async ({ page }) => {
  const user = { name: "Budi Akun", password: "abcd1234", ...uniqueIdentity("budi") };
  await signUp(page, user);

  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1, name: user.name })).toBeVisible();
  await page.getByLabel("Name").fill("Budi Baru");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Profile updated.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Budi Baru" })).toBeVisible();

  await page.getByRole("tab", { name: "Orders" }).click();
  await expect(page.getByText("Orders you place will appear here.")).toBeVisible();
});

test("URL lama /masuk dan /daftar membuka drawer akun lewat redirect", async ({ page }) => {
  await page.goto("/masuk");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Welcome to Khena" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign In", exact: true })).toBeVisible();

  await page.goto("/daftar");
  await expect(page.getByRole("button", { name: "Create Account" })).toBeVisible();
});
