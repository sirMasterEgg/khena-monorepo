/**
 * Kalimat singkat di kartu kategori. Backend tidak menyimpan blurb kategori, jadi dipetakan
 * statis per slug di presentasi (teks salinan situs lama). Slug baru memakai kalimat umum.
 */
const CATEGORY_BLURBS: Record<string, string> = {
  sofa: "Deep-seated sofas built for slow afternoons.",
  "lounge-chair": "A single seat, endlessly inviting.",
  "coffee-table": "The quiet centerpiece of every living room.",
  "dining-table": "Gather around solid timber, built to last generations.",
  "dining-chair": "Considered comfort for long dinners.",
  "bed-frame": "A calm foundation for rest.",
};

const DEFAULT_BLURB = "Considered pieces, made to be lived with.";

export function categoryBlurb(slug: string): string {
  return CATEGORY_BLURBS[slug] ?? DEFAULT_BLURB;
}
