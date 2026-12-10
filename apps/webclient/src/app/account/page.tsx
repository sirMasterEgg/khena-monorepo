import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPage } from "@/presentation/components/account/account-page";
import { RequireAuth } from "@/presentation/components/auth/require-auth";

export const metadata: Metadata = {
  title: "Account",
  description: "Manage your Khena account.",
};

export default function Account() {
  return (
    <RequireAuth>
      {/* useSearchParams (tab awal) butuh boundary Suspense supaya build statis Next 16 tidak gagal. */}
      <Suspense fallback={null}>
        <AccountPage />
      </Suspense>
    </RequireAuth>
  );
}
