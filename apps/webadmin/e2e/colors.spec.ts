import { expect, test } from "@playwright/test";
import { loginAsOwner } from "./helpers/auth";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;

test("tambah material type dan warna, lalu hapus material type yang dipakai gagal", async ({
  page,
  browser,
}) => {
  await loginAsOwner(page);
  await page.goto("/color");
  const finish = `E2E Finish ${Date.now()}`;
  const colorName = `E2E Warna ${Date.now()}`;

  // Tambah material type.
  await page.getByRole("button", { name: "Add material type" }).click();
  await page.getByPlaceholder("Material type name").fill(finish);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Material type created")).toBeVisible();
  await expect(page.getByText(`${finish} (0)`)).toBeVisible();

  // Tambah warna ke finish itu.
  await page.getByRole("button", { name: `Add ${finish} color` }).click();
  await page.getByLabel("Color name").fill(colorName);
  await page.getByLabel("Colour").fill("b23a2f");
  await page.getByRole("button", { name: "Add color" }).click();
  await expect(page.getByText("Color created")).toBeVisible();
  await expect(page.getByText(`${finish} (1)`)).toBeVisible();
  await expect(page.getByText(colorName).first()).toBeVisible();

  // Finish baru: warna ditambahkan lewat API supaya UI (belum refresh) masih mengira finish kosong.
  const other = `E2E Finish Basi ${Date.now()}`;
  await page.getByRole("button", { name: "Add material type" }).click();
  await page.getByPlaceholder("Material type name").fill(other);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(`${other} (0)`)).toBeVisible();

  // Sesi admin kedua (konteks terpisah) supaya token CSRF sesi utama tidak terganggu.
  const second = await browser.newContext();
  const page2 = await second.newPage();
  await loginAsOwner(page2);
  const csrf = (await (await page2.request.get(`${API}/admin/auth/csrf`)).json()).data.csrfToken;
  const finishes = (await (await page2.request.get(`${API}/admin/finishes?limit=100`)).json()).data;
  const target = finishes.find((f: { name: string }) => f.name === other);
  const created = await page2.request.post(`${API}/admin/colors`, {
    headers: { "X-CSRF-Token": csrf },
    data: { name: `${colorName} API`, hexCode: "#112233", finishId: target.id },
  });
  expect(created.status()).toBe(201);
  await second.close();

  // Hapus finish yang (di server) sudah dipakai → 409, notifikasi tampil.
  await page.getByLabel(`Delete material type ${other}`).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("This finish is still used by colors.")).toBeVisible();
});

test("validasi hex warna ditampilkan di modal", async ({ page }) => {
  await loginAsOwner(page);
  await page.goto("/color");
  await page
    .getByRole("button", { name: /^Add .* color$/ })
    .first()
    .click();
  await page.getByLabel("Color name").fill("Tanpa Hex");
  await page.getByLabel("Colour").fill("abc");
  await page.getByRole("button", { name: "Add color" }).click();
  await expect(page.getByText("Hex must be 6 characters, e.g. b23a2f")).toBeVisible();
});
