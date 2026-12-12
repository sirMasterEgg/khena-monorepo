import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { containerServer } from "../../../container.server";

// Dipanggil backend setelah perubahan admin yang memengaruhi storefront (K53).
const bodySchema = z.object({
  tags: z
    .array(
      z
        .string()
        .max(200)
        .regex(/^[a-z0-9:_-]+$/),
    )
    .min(1)
    .max(50),
});

function secretMatches(received: string | null): boolean {
  const expected = containerServer.revalidateSecret;
  if (!received || !expected) return false;
  // Di-hash dulu supaya panjangnya sama: `timingSafeEqual` menolak buffer yang berbeda panjang.
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

export async function POST(request: Request): Promise<Response> {
  if (!secretMatches(request.headers.get("x-revalidate-secret"))) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ ok: false }, { status: 400 });

  // `expire: 0`, bukan "max": perubahan admin harus tampil pada refresh berikutnya, bukan setelah satu
  // kali lagi menyajikan data lama (anjuran docs revalidateTag untuk pemanggil di luar Server Action).
  for (const tag of body.data.tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ ok: true, revalidated: body.data.tags.length });
}
