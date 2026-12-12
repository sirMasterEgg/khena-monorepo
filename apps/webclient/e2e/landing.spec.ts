import { type APIRequestContext, expect, test } from "@playwright/test";
import { loginAdmin } from "./helpers/admin";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "5100"}/api`;
/** PNG 1x1: seed sample tidak membawa gambar, sedangkan `alt` hanya tampil kalau gambarnya ada. */
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
/** Alt hero pada `seed --sample`. */
const SEEDED_ALT = {
  mainHero: "Sofa and oak table in a sunlit living room",
  bottomHero: "Wood accent panels in a finished room",
};

interface HeroRow {
  id: string;
  section: string;
  data: { image: { url: string; alt: string } };
}

/** Mengunggah gambar ke kedua hero tanpa mengubah alt yang tersimpan. */
async function uploadHeroImages(request: APIRequestContext) {
  const headers = await loginAdmin(request);
  const response = await request.get(`${API}/admin/pages?page=home`);
  const rows = ((await response.json()) as { data: HeroRow[] }).data;
  for (const section of Object.keys(SEEDED_ALT)) {
    const row = rows.find((item) => item.section === section);
    if (!row) throw new Error(`section ${section} tidak ada`);
    const data = { ...row.data, image: { url: "@file:f0", alt: row.data.image.alt } };
    const patched = await request.patch(`${API}/admin/pages/${row.id}`, {
      headers,
      multipart: {
        data: JSON.stringify(data),
        f0: { name: "hero.png", mimeType: "image/png", buffer: PIXEL },
      },
    });
    if (!patched.ok())
      throw new Error(`upload hero gagal: ${patched.status()} ${await patched.text()}`);
  }
}

test("landing: gambar hero memakai alt text dari CMS", async ({ page, request }) => {
  await uploadHeroImages(request);
  // Lewati cache fetch `next dev`: spec lain sudah membuka landing sebelum gambar diunggah.
  await page.setExtraHTTPHeaders({ "cache-control": "no-cache" });
  await page.goto("/");

  for (const alt of Object.values(SEEDED_ALT)) {
    await expect(page.getByRole("img", { name: alt })).toBeAttached();
  }
});
