import { BusinessRuleError } from "./errors";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;

/** "Sofa & Kursi Tamu" → "sofa-kursi-tamu". Aksen dibuang, simbol menjadi tanda hubung. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

export function assertValidSlug(slug: string): void {
  if (!SLUG_PATTERN.test(slug) || slug.length > MAX_SLUG_LENGTH) {
    throw new BusinessRuleError("invalid slug");
  }
}

/**
 * Slug unik dari teks bebas: polos bila belum dipakai, bentrok diberi sufiks `-2`, `-3`, dst.
 * `fallback` dipakai bila teks tidak menyisakan karakter valid (mis. hanya emoji).
 */
export async function uniqueSlug(
  text: string,
  isTaken: (slug: string) => Promise<boolean>,
  fallback = "item",
): Promise<string> {
  const base = slugify(text) || fallback;
  if (!(await isTaken(base))) return base;
  for (let attempt = 2; attempt <= 100; attempt++) {
    const candidate = `${base}-${attempt}`;
    if (!(await isTaken(candidate))) return candidate;
  }
  throw new BusinessRuleError("failed to generate unique slug");
}

/**
 * Kandidat slug berurutan: `slug`, `slug-2`, … `slug-<max>`. Slug panjang dipotong supaya akhiran
 * tetap muat di batas panjang.
 */
export function slugCandidates(slug: string, max = 50): string[] {
  return Array.from({ length: max }, (_, index) => {
    if (index === 0) return slug;
    const suffix = `-${index + 1}`;
    return `${slug.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, "")}${suffix}`;
  });
}
