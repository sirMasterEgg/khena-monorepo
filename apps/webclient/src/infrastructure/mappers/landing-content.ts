import type { PublicPageDto } from "@khena/shared";
import { LANDING_FALLBACK } from "../../application/storefront/landing-fallback";
import type {
  ContentImage,
  CraftmanshipContent,
  CraftmanshipSlide,
  HeroContent,
  LandingContent,
  SignatureCollectionContent,
} from "../../domain/entities/landing-content";

const CRAFTMANSHIP_INTERVAL_MIN_MS = 1000;

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** String tidak kosong, selain itu `undefined` (CMS belum diisi). */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function sectionData(rows: PublicPageDto[], section: string): Raw {
  const data: unknown = rows.find((row) => row.section === section)?.data;
  return isRecord(data) ? data : {};
}

/**
 * Gambar CMS bisa berupa string URL polos (seed backend) atau objek `{url, alt}`.
 * `alt` selalu terisi supaya gambar tidak pernah lolos tanpa teks alternatif.
 */
function toContentImage(raw: unknown, fallbackAlt: string): ContentImage {
  if (typeof raw === "string") return { url: text(raw), alt: fallbackAlt };
  if (isRecord(raw)) return { url: text(raw.url), alt: text(raw.alt) ?? fallbackAlt };
  return { url: undefined, alt: fallbackAlt };
}

function toHeroContent(rows: PublicPageDto[], section: string, fallback: HeroContent): HeroContent {
  const data = sectionData(rows, section);
  const headline = text(data.headline) ?? fallback.headline;
  return {
    eyebrow: text(data.eyebrow) ?? fallback.eyebrow,
    headline,
    image: toContentImage(data.image, headline),
    ctaLabel: text(data.ctaLabel) ?? fallback.ctaLabel,
    ctaHref: text(data.ctaHref) ?? fallback.ctaHref,
  };
}

function toCraftmanshipContent(
  rows: PublicPageDto[],
  fallback: CraftmanshipContent,
): CraftmanshipContent {
  const data = sectionData(rows, "craftmanship");
  const rawSlides: unknown[] = Array.isArray(data.slides) ? data.slides : [];
  const slides: CraftmanshipSlide[] = rawSlides
    .filter(isRecord)
    .filter((slide) => Boolean(text(slide.title)) || Boolean(text(slide.body)))
    .map((slide) => ({
      title: text(slide.title) ?? "",
      body: text(slide.body) ?? "",
      image: text(slide.image),
    }));
  const interval = typeof data.intervalMs === "number" && data.intervalMs > 0 ? data.intervalMs : 0;
  return {
    eyebrow: text(data.eyebrow) ?? fallback.eyebrow,
    slides: slides.length > 0 ? slides : fallback.slides,
    intervalMs:
      interval > 0 ? Math.max(interval, CRAFTMANSHIP_INTERVAL_MIN_MS) : fallback.intervalMs,
    ctaLabel: text(data.ctaLabel) ?? fallback.ctaLabel,
    ctaHref: text(data.ctaHref) ?? fallback.ctaHref,
  };
}

function toSignatureCollection(
  rows: PublicPageDto[],
  fallback: SignatureCollectionContent,
): SignatureCollectionContent {
  const data = sectionData(rows, "signatureCollection");
  const title = text(data.title) ?? fallback.title;
  return { title, image: toContentImage(data.image, title) };
}

function toFeaturedProductIds(rows: PublicPageDto[]): string[] {
  const ids: unknown[] = Array.isArray(sectionData(rows, "designedForLife").productIds)
    ? (sectionData(rows, "designedForLife").productIds as unknown[])
    : [];
  return ids.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
}

/** `GET /api/pages?page=home` menjadi `LandingContent`, field demi field, dengan fallback. */
export function toLandingContent(rows: PublicPageDto[]): LandingContent {
  return {
    mainHero: toHeroContent(rows, "mainHero", LANDING_FALLBACK.mainHero),
    bottomHero: toHeroContent(rows, "bottomHero", LANDING_FALLBACK.bottomHero),
    craftmanship: toCraftmanshipContent(rows, LANDING_FALLBACK.craftmanship),
    signatureCollection: toSignatureCollection(rows, LANDING_FALLBACK.signatureCollection),
    featuredProductIds: toFeaturedProductIds(rows),
  };
}
