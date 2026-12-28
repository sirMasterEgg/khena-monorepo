import { expect, test } from "@playwright/test";
import { adminDelete, adminPatch, adminPost } from "./helpers/admin";

// Storefront tanpa cache data (K61): perubahan admin tampil pada pemuatan halaman berikutnya.
test("perubahan koleksi di admin langsung tampil di storefront", async ({ page, request }) => {
  const name = `E2E Koleksi ${Date.now()}`;
  const id = await adminPost(request, "/admin/collections", {
    name,
    status: "published",
    variantIds: [],
  });
  await page.goto("/collections");
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();

  const renamed = `${name} Baru`;
  await adminPatch(request, `/admin/collections/${id}`, { name: renamed });
  // Satu kali muat, tanpa `toPass`: percobaan ulang akan menyembunyikan cache yang tersisa.
  await page.goto("/collections");
  await expect(page.getByText(renamed, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);

  await adminDelete(request, `/admin/collections/${id}`);
});

test("endpoint revalidate sudah tidak ada", async ({ request }) => {
  const response = await request.post("/api/revalidate", { data: { tags: ["products"] } });
  expect(response.status()).toBe(404);
});
