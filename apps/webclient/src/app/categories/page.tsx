import type { Metadata } from "next";
import { getCategoriesWithCounts } from "@/application/storefront/storefront.use-cases";
import { containerServer } from "@/container.server";
import { RevealStagger } from "@/presentation/components/motion/reveal-stagger";
import { CategoryCard } from "@/presentation/components/product/category-card";
import { Container } from "@/presentation/components/ui/container";
import { Eyebrow } from "@/presentation/components/ui/eyebrow";
import { categoryBlurb } from "@/presentation/lib/category-blurbs";

export const metadata: Metadata = {
  title: "Shop by Category",
  description: "Browse Khena furniture by category.",
};

export default async function CategoriesPage() {
  const categories = await getCategoriesWithCounts(containerServer.taxonomy);

  return (
    <Container>
      <div className="mx-auto max-w-190 pt-20 text-center">
        <Eyebrow>Shop by Room</Eyebrow>
        <h1 className="mt-4 font-display text-h1">Categories</h1>
        <p className="mt-4 text-body-lg text-muted">
          From sofas to bed frames — find the piece that fits your space.
        </p>
      </div>

      <RevealStagger className="grid grid-cols-1 gap-8 py-15 sm:grid-cols-2 lg:grid-cols-3 lg:py-30">
        {categories.map(({ category, pieceCount }) => (
          <CategoryCard
            key={category.id}
            category={category}
            blurb={categoryBlurb(category.slug)}
            pieceCount={pieceCount}
          />
        ))}
      </RevealStagger>
    </Container>
  );
}
