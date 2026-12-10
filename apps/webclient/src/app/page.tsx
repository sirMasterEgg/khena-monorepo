import { Suspense } from "react";
import { HomeContent } from "@/presentation/views/HomeContent";

export default function Home() {
  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <HomeContent />
      </Suspense>
    </>
  );
}
