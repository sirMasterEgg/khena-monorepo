import {
  getCollectionCatalog,
  getFeaturedProducts,
  getLandingContent,
} from "@/application/storefront/storefront.use-cases";
import { containerServer } from "@/container.server";
import type { CollectionSummary } from "@/domain/entities/collection-summary";
import { CollectionCarousel } from "@/presentation/components/landing/collection-carousel";
import { DesignedForLife } from "@/presentation/components/landing/designed-for-life";
import { HeroSection } from "@/presentation/components/landing/hero-section";
import { MaterialsCarousel } from "@/presentation/components/landing/materials-carousel";
import { ProductHeroBanner } from "@/presentation/components/landing/product-hero-banner";
import { SignatureCollectionBlock } from "@/presentation/components/landing/signature-collection-block";
import {
  COLLECTION_CAROUSEL_INTERVAL_MS,
  SIGNATURE_COLLECTION_VARIANT,
} from "@/presentation/lib/landing-variants";

async function loadCarouselCollections(): Promise<CollectionSummary[]> {
  try {
    return (await getCollectionCatalog(containerServer.collections, { limit: 10 })).items;
  } catch (error) {
    console.error("[landing] gagal memuat koleksi untuk carousel", error);
    return [];
  }
}

export default async function Home() {
  const isCarousel: boolean = SIGNATURE_COLLECTION_VARIANT === "carousel";

  // Varian "block" tidak butuh data koleksi sama sekali: jangan menembak endpoint yang hasilnya dibuang.
  const [landing, collections] = await Promise.all([
    getLandingContent(containerServer.landing),
    isCarousel ? loadCarouselCollections() : Promise.resolve([]),
  ]);

  // Berurutan: butuh `landing.featuredProductIds` dulu.
  const featuredProducts = await getFeaturedProducts(
    containerServer.featuredProducts,
    landing.featuredProductIds,
  );

  return (
    <>
      <HeroSection content={landing.mainHero} />
      {isCarousel ? (
        <CollectionCarousel
          title={landing.signatureCollection.title}
          collections={collections}
          intervalMs={COLLECTION_CAROUSEL_INTERVAL_MS}
        />
      ) : (
        <SignatureCollectionBlock content={landing.signatureCollection} />
      )}
      <MaterialsCarousel content={landing.craftmanship} />
      <DesignedForLife products={featuredProducts} />
      <ProductHeroBanner content={landing.bottomHero} />
      <div className="h-35" aria-hidden="true" />
    </>
  );
}
