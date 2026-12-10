import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInView } from "@/presentation/views/SignInView";

export const metadata: Metadata = { title: "Masuk" };

export default function Page() {
  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <SignInView />
      </Suspense>
    </>
  );
}
