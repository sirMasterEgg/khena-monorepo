import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountView } from "@/presentation/views/AccountView";

export const metadata: Metadata = { title: "Akun" };

export default function Page() {
  return (
    <>
      <Suspense fallback={<p className="py-10 text-center text-stone-500">Memuat…</p>}>
        <AccountView />
      </Suspense>
    </>
  );
}
