import { type Browser, expect, type Page, test } from "@playwright/test";
import { login, loginAsOwner } from "./helpers/auth";

async function menuOf(page: Page) {
  await page.locator("nav .mantine-NavLink-label").first().waitFor();
  return page.locator("nav .mantine-NavLink-label").allTextContents();
}

/** Owner membuat role berisi `permissions` dan satu admin, lalu login sebagai admin itu. */
async function loginAsNewStaff(
  page: Page,
  browser: Browser,
  options: { roleName: string; name: string; email: string; permissions: string[] },
) {
  await loginAsOwner(page);

  await page.goto("/settings/roles");
  await page.getByRole("button", { name: "Add Role" }).click();
  await page.getByLabel("Name").fill(options.roleName);
  for (const permission of options.permissions) {
    await page.getByRole("checkbox", { name: permission, exact: true }).check();
  }
  await page.getByRole("button", { name: "Create role" }).click();
  await expect(page.getByText("Role created")).toBeVisible();

  await page.goto("/settings/users");
  await page.getByRole("button", { name: "Add User" }).click();
  await page.getByLabel("Name").fill(options.name);
  await page.getByLabel("Email").fill(options.email);
  await page.getByRole("dialog").getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: options.roleName, exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel(/^Password/)
    .fill("rahasia123");
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("User created")).toBeVisible();

  const staffPage = await (await browser.newContext()).newPage();
  await login(staffPage, options.email, "rahasia123");
  await expect(staffPage.getByTestId("admin-name")).toHaveText(options.name);
  return staffPage;
}

test("role terbatas: menu terbatas, /orders 403, tombol tambah produk tidak ada", async ({
  page,
  browser,
}) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Staf Katalog ${tag}`,
    name: `Staf ${tag}`,
    email: `staf${tag}@khena.local`,
    permissions: ["category (all)", "product.read"],
  });
  const menu = await menuOf(staffPage);
  expect(menu).toContain("Categories");
  expect(menu).toContain("Products");
  for (const hidden of ["Orders", "Color", "Stocks", "Departments & Types"]) {
    expect(menu).not.toContain(hidden);
  }

  await staffPage.goto("/products");
  await expect(staffPage.getByRole("heading", { name: "Products", exact: true })).toBeVisible();
  await expect(staffPage.getByRole("button", { name: "Add New Product" })).toHaveCount(0);

  await staffPage.goto("/orders");
  await expect(staffPage.getByTestId("forbidden-page")).toBeVisible();
  await expect(staffPage.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await expect(staffPage.getByText("You don't have permission to view this page.")).toBeVisible();

  // Tanpa administrator.read dan role.read: menu akun tidak punya "Users and Roles".
  await staffPage.getByTestId("admin-name").click();
  await expect(staffPage.getByRole("menuitem", { name: "Profile" })).toBeVisible();
  await expect(staffPage.getByRole("menuitem", { name: "Users and Roles" })).toHaveCount(0);
  await staffPage.keyboard.press("Escape");

  // Tanpa administrator.read dan role.read: Settings tetap ada, tab Users/Roles tidak.
  expect(menu).toContain("Settings");
  await staffPage.goto("/settings/general");
  await expect(staffPage.getByRole("tab", { name: "General" })).toBeVisible();
  await expect(staffPage.getByRole("tab", { name: /^Users/ })).toHaveCount(0);
  await expect(staffPage.getByRole("tab", { name: /^Roles/ })).toHaveCount(0);
  await staffPage.goto("/settings/users");
  await expect(staffPage).toHaveURL(/\/forbidden$/);
  await expect(staffPage.getByTestId("forbidden-page")).toBeVisible();
});

test("hanya category.read: tanpa tombol tulis, filter room type berisi, URL lain Access denied", async ({
  page,
  browser,
}) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Lihat Kategori ${tag}`,
    name: `Lihat Kategori ${tag}`,
    email: `kategori${tag}@khena.local`,
    permissions: ["category.read"],
  });

  await staffPage.goto("/categories");
  await staffPage.getByPlaceholder("Search categories...").fill("Sofa");
  await expect(staffPage.getByRole("cell", { name: "Sofa", exact: true })).toBeVisible();
  await expect(staffPage.getByRole("button", { name: "Add Category" })).toHaveCount(0);
  await expect(staffPage.getByLabel(/^Category menu /)).toHaveCount(0);
  await expect(staffPage.getByRole("checkbox")).toHaveCount(0);

  // GET /admin/room-types boleh dengan category.read, jadi filter tidak kosong.
  await staffPage.getByPlaceholder("Room Type").click();
  await expect(staffPage.getByRole("option").first()).toBeVisible();

  await staffPage.goto("/categories/new");
  await expect(staffPage.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await staffPage.goto("/products");
  await expect(staffPage.getByRole("heading", { name: "Access denied" })).toBeVisible();
  await expect(staffPage.getByRole("button", { name: "Go Back" })).toBeVisible();
});

test("Quick Action dashboard hanya berisi aksi yang diizinkan", async ({ page, browser }) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Dashboard ${tag}`,
    name: `Dashboard ${tag}`,
    email: `dashboard${tag}@khena.local`,
    permissions: ["dashboard.read", "order.read"],
  });

  await staffPage.goto("/");
  await expect(staffPage.getByRole("link", { name: "View Orders" })).toBeVisible();
  for (const hidden of [
    "Add New Product",
    "Add New Collection",
    "Manage Users & Roles",
    "Upload Media",
  ]) {
    await expect(staffPage.getByRole("link", { name: hidden })).toHaveCount(0);
  }
});

test("tanpa dashboard.read: beranda diarahkan ke menu pertama, Go Back berfungsi", async ({
  page,
  browser,
}) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Lihat Produk ${tag}`,
    name: `Lihat Produk ${tag}`,
    email: `produk${tag}@khena.local`,
    permissions: ["product.read"],
  });

  await staffPage.goto("/");
  await expect(staffPage).toHaveURL(/\/products$/);
  await expect(staffPage.getByRole("heading", { name: "Products", exact: true })).toBeVisible();

  // Navigasi di dalam app (page.goto memuat ulang dokumen, riwayat router mulai dari nol lagi).
  // Berupa string karena tsconfig e2e tidak memuat tipe DOM.
  await staffPage.evaluate(`
    const idx = (history.state?.idx ?? 0) + 1;
    history.pushState({ usr: null, key: "e2e", idx }, "", "/halaman-tidak-ada");
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  `);
  await expect(staffPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await staffPage.getByRole("button", { name: "Go Back" }).click();
  await expect(staffPage).toHaveURL(/\/products$/);

  // Dibuka langsung di tab baru: tidak ada riwayat, jadi ke beranda (lalu dialihkan lagi).
  const newTab = await staffPage.context().newPage();
  await newTab.goto("/halaman-tidak-ada");
  await newTab.getByRole("button", { name: "Go Back" }).click();
  await expect(newTab).toHaveURL(/\/products$/);
});

test("role tanpa permission: beranda menampilkan sapaan", async ({ page, browser }) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Tanpa Akses ${tag}`,
    name: `Tanpa Akses ${tag}`,
    email: `kosong${tag}@khena.local`,
    permissions: [],
  });

  await expect(
    staffPage.getByRole("heading", { name: `Welcome, Tanpa Akses ${tag}` }),
  ).toBeVisible();
  await expect(staffPage.getByText("Please contact an owner to request access.")).toBeVisible();
  await expect(staffPage).toHaveURL(/\/$/);
});

test("menu yang halamannya terlarang tidak ditampilkan", async ({ page, browser }) => {
  const tag = Date.now();
  const staffPage = await loginAsNewStaff(page, browser, {
    roleName: `E2E Menu Terbatas ${tag}`,
    name: `Menu Terbatas ${tag}`,
    email: `menu${tag}@khena.local`,
    // Keduanya tidak cukup untuk route-nya (purchase_order.read, department.read).
    permissions: ["supplier.read", "employment_type.read"],
  });

  const menu = await menuOf(staffPage);
  expect(menu).toContain("Settings");
  expect(menu).not.toContain("Purchasing");
  expect(menu).not.toContain("Departments & Types");
});
