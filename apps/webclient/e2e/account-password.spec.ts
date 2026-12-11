import { expect, test } from "@playwright/test";
import { uniqueIdentity } from "./helpers/api";
import { signUp } from "./helpers/ui";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
const APP_URL = `http://localhost:${process.env.E2E_APP_PORT ?? "3100"}`;
// better-auth menolak request ber-cookie yang Origin-nya tidak ada di trustedOrigins.
const headers = { origin: APP_URL };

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
