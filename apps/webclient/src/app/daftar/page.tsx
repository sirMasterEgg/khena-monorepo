import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpView } from "@/presentation/views/SignUpView";

export const metadata: Metadata = { title: "Daftar" };

export default function Page() {
  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <SignUpView />
      </Suspense>
    </>
  );
}
