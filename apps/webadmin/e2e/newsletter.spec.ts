import { expect, test } from "@playwright/test";
import { publicPost } from "./helpers/api";
import { loginAsOwner } from "./helpers/auth";

test("newsletter: subscriber dan catalogue request tampil lalu bisa dihapus", async ({
  page,
  request,
}) => {
  const stamp = Date.now();
  const email = `sub.${stamp}@example.com`;
  await publicPost(request, "/newsletter/subscribe", { email });
  // Email yang sama dua kali tidak menghasilkan duplikat.
  await publicPost(request, "/newsletter/subscribe", { email });
  const leadEmail = `lead.${stamp}@example.com`;
  await publicPost(request, "/leads", {
    firstName: "Lead",
    lastName: "E2E",
    email: leadEmail,
    country: "Indonesia",
    industry: "Hospitality",
    marketingConsent: true,
    privacyConsent: true,
  });

  await loginAsOwner(page);
  await page.goto("/newsletter");
  await expect(page.getByRole("row", { name: new RegExp(email) })).toHaveCount(1);

  await page
    .getByRole("row", { name: new RegExp(email) })
    .getByRole("button")
    .click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(email)).toHaveCount(0);

  await page.getByRole("tab", { name: "Catalogue Requests" }).click();
  await expect(page.getByText(leadEmail)).toBeVisible();
  await page
    .getByRole("row", { name: new RegExp(leadEmail) })
    .getByRole("button")
    .click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(leadEmail)).toHaveCount(0);
});
