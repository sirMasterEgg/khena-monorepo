import { Suspense } from "react";
import { PageView } from "@/presentation/components/PageView";
import { HomeContent } from "@/presentation/views/HomeContent";

export default function Home() {
  return (
    <>
      <PageView route="/" />
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <HomeContent />
      </Suspense>
    </>
  );
}
