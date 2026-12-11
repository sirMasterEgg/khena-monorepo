import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { publicForm, publicPost } from "./helpers/api";
import { login, loginAsOwner } from "./helpers/auth";

// Database dipakai bersama antar spec: hanya selisih badge yang diperiksa, dengan subjek unik.

const bell = (page: Page) => page.getByRole("button", { name: "Notifications" });
const badge = (page: Page) => page.getByTestId("notification-badge");

/** Angka badge; 0 kalau badge tidak ada. Sekali baca: badge bisa hilang kapan saja. */
async function unreadOf(page: Page): Promise<number> {
  const [text] = await badge(page).allTextContents();
  return text ? Number(text) : 0;
}

/** Menjalankan `action` (mis. login) lalu menunggu badge awal termuat dan stream tersambung. */
async function connected(page: Page, action: () => Promise<void>) {
  const summary = page.waitForResponse((r) => r.url().endsWith("/admin/notifications/summary"));
  const stream = page.waitForResponse((r) => r.url().endsWith("/admin/notifications/stream"));
  await action();
  await Promise.all([summary, stream]);
}

function sendMessage(request: APIRequestContext, subject: string) {
  return publicForm(request, "/inquiries", {
    name: "Pengirim Notifikasi",
    email: "notifikasi.e2e@example.com",
    phone: "081234567890",
    subject,
    message: "Is this still available?",
  });
}

test("notifications: realtime, buka dari lonceng, dan tandai semua", async ({ page, request }) => {
  const subject = `Notifikasi ${Date.now()}`;
  await connected(page, () => loginAsOwner(page));
  const before = await unreadOf(page);

  await sendMessage(request, subject);
  // Tanpa reload.
  await expect.poll(() => unreadOf(page), { timeout: 10_000 }).toBe(before + 1);
  await expect(page.getByRole("alert").filter({ hasText: subject })).toBeVisible();

  await bell(page).click();
  const item = page.getByRole("dialog").getByRole("button", { name: new RegExp(subject) });
  await expect(item).toContainText("New contact message");
  await item.click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await expect.poll(() => unreadOf(page)).toBe(before);

  // Notifikasi kedua supaya "Mark all as read" pasti punya sesuatu untuk ditandai.
  await sendMessage(request, `${subject} kedua`);
  await expect.poll(() => unreadOf(page), { timeout: 10_000 }).toBe(before + 1);
  await bell(page).click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(badge(page)).toHaveCount(0);
});

test("notifications: admin tanpa inquiry.read tidak menerima pesan kontak", async ({
  page,
  browser,
  request,
}) => {
  const tag = Date.now();
  const email = `notif${tag}@khena.local`;
  const roleName = `E2E Katalog Notifikasi ${tag}`;
  await loginAsOwner(page);

  await page.goto("/settings/roles");
  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByLabel("Name").fill(roleName);
  await page.getByRole("checkbox", { name: "lead.read", exact: true }).check();
  await page.getByRole("button", { name: "Create role" }).click();
  await expect(page.getByText("Role created")).toBeVisible();

  await page.goto("/settings/users");
  await page.getByRole("button", { name: "Add User" }).click();
  await page.getByLabel("Name").fill(`Notif ${tag}`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("dialog").getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: roleName, exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel(/^Password/)
    .fill("rahasia123");
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("User created")).toBeVisible();

  const staff = await (await browser.newContext()).newPage();
  await connected(staff, () => login(staff, email, "rahasia123"));
  expect(await unreadOf(staff)).toBe(0);

  await sendMessage(request, `Tersembunyi ${tag}`);
  await staff.waitForTimeout(5000);
  expect(await unreadOf(staff)).toBe(0);

  // Kontrol: koneksinya hidup, kejadian yang permission-nya dimiliki tetap sampai.
  await publicPost(request, "/leads", {
    firstName: "Ana",
    lastName: `E2E ${tag}`,
    email: `lead${tag}@example.com`,
    country: "Indonesia",
    industry: "Hospitality",
    marketingConsent: false,
    privacyConsent: true,
  });
  await expect.poll(() => unreadOf(staff), { timeout: 10_000 }).toBe(1);
  await staff.context().close();
});
