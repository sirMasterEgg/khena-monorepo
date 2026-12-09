import type { Metadata } from "next";
import { Suspense } from "react";
import { PageView } from "@/presentation/components/PageView";
import { AccountView } from "@/presentation/views/AccountView";

export const metadata: Metadata = { title: "Akun" };

export default function Page() {
  return (
    <>
      <PageView route="/akun" />
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <AccountView />
      </Suspense>
    </>
  );
}
