import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  getAssemblyManuals,
  getContractProjects,
  getOpenCareers,
  getQaItems,
} from "@/application/info/info.use-cases";
import { containerServer } from "@/container.server";
import { AssemblyPage } from "@/presentation/components/info/assembly-page";
import { CarePage } from "@/presentation/components/info/care-page";
import { CareerPage } from "@/presentation/components/info/career-page";
import { CataloguePage } from "@/presentation/components/info/catalogue-page";
import { ContractPage } from "@/presentation/components/info/contract-page";
import { FaqPage } from "@/presentation/components/info/faq-page";
import { QaInfoPage } from "@/presentation/components/info/qa-info-page";
import { StaticInfoPageView } from "@/presentation/components/info/static-info-page";
import { RETURNS_HEADER, SHIPPING_HEADER } from "@/presentation/lib/info-fallback";
import {
  STATIC_INFO_PAGES,
  STATIC_INFO_SLUGS,
  type StaticInfoPageSlug,
} from "@/presentation/lib/static-info-pages";

/** Halaman yang isinya dari CMS. */
const DYNAMIC_SLUGS = ["faq", "care", "shipping", "returns", "assembly", "contract"] as const;
type DynamicSlug = (typeof DYNAMIC_SLUGS)[number];

const INTERACTIVE_SLUGS = ["career", "catalogue"] as const;
type InteractiveSlug = (typeof INTERACTIVE_SLUGS)[number];

type NonStaticSlug = DynamicSlug | InteractiveSlug;

// Caching konten CMS ditangani `revalidateSeconds` pada fetch server; halaman tidak dibuat statis
// saat build karena backend belum tentu hidup.

function isStaticSlug(slug: string): slug is StaticInfoPageSlug {
  return (STATIC_INFO_SLUGS as string[]).includes(slug);
}

function isDynamicSlug(slug: string): slug is DynamicSlug {
  return (DYNAMIC_SLUGS as readonly string[]).includes(slug);
}

function isInteractiveSlug(slug: string): slug is InteractiveSlug {
  return (INTERACTIVE_SLUGS as readonly string[]).includes(slug);
}

function isNonStaticSlug(slug: string): slug is NonStaticSlug {
  return isDynamicSlug(slug) || isInteractiveSlug(slug);
}

type InfoPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: InfoPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (isStaticSlug(slug)) {
    const page = STATIC_INFO_PAGES[slug];
    return { title: page.title, description: page.intro };
  }
  return {};
}

/** Router untuk halaman /info/[slug] — bagian 4.9 issue.md + issue #27. */
async function InfoPageContent({ params }: InfoPageProps) {
  const { slug } = await params;

  if (isStaticSlug(slug)) {
    return <StaticInfoPageView page={STATIC_INFO_PAGES[slug]} />;
  }

  if (!isNonStaticSlug(slug)) {
    notFound();
  }

  switch (slug) {
    case "faq": {
      const items = await getQaItems(containerServer.infoContent, "faq");
      return <FaqPage items={items} />;
    }
    case "care": {
      const items = await getQaItems(containerServer.infoContent, "care");
      return <CarePage items={items} />;
    }
    case "shipping": {
      const items = await getQaItems(containerServer.infoContent, "shipping");
      return <QaInfoPage {...SHIPPING_HEADER} items={items} />;
    }
    case "returns": {
      const items = await getQaItems(containerServer.infoContent, "returns");
      return <QaInfoPage {...RETURNS_HEADER} items={items} />;
    }
    case "assembly": {
      const manuals = await getAssemblyManuals(containerServer.infoContent);
      return <AssemblyPage manuals={manuals} />;
    }
    case "contract": {
      const projects = await getContractProjects(containerServer.infoContent);
      return <ContractPage projects={projects} />;
    }
    case "career": {
      // Sengaja ditangkap di sini, bukan di use case: halaman yang tahu cara
      // menampilkan kegagalan tanpa mematikan seluruh /info/[slug] (D8).
      // JSX tidak dikonstruksi di dalam try/catch (aturan react-hooks/error-boundaries)
      // — sama seperti pola /collections & /shop.
      let careers: Awaited<ReturnType<typeof getOpenCareers>> | null = null;
      try {
        careers = await getOpenCareers(containerServer.careers);
      } catch (error) {
        console.error("[career] gagal memuat lowongan", error);
      }
      return <CareerPage careers={careers ?? []} failed={careers === null} />;
    }
    case "catalogue":
      return <CataloguePage />;
    default:
      notFound();
  }
}

/** Data runtime (`params`/`searchParams`) dibaca di dalam Suspense supaya cangkang halaman tetap bisa diprerender. */
export default function InfoPage(props: Parameters<typeof InfoPageContent>[0]) {
  return (
    <Suspense fallback={null}>
      <InfoPageContent {...props} />
    </Suspense>
  );
}
