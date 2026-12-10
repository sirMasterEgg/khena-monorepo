"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useUi } from "@/presentation/providers/ui-provider";

/**
 * Membuka drawer dari URL: `/?auth=signin`, `/?auth=signup`, `/?cart=open`. Dipakai redirect route 08
 * (`/masuk`, `/daftar`, `/keranjang`) dan tautan dari email. Parameter dihapus dari URL setelah
 * dipakai supaya refresh atau tombol back tidak membuka drawer lagi.
 */
export function UrlOverlayTrigger() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { open, openAccount } = useUi();
  const auth = params.get("auth");
  const cart = params.get("cart");

  useEffect(() => {
    if (auth !== "signin" && auth !== "signup" && cart !== "open") return;
    if (auth === "signin") openAccount("signin");
    else if (auth === "signup") openAccount("register");
    else open("cart");
    const rest = new URLSearchParams(params.toString());
    rest.delete("auth");
    rest.delete("cart");
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [auth, cart, params, pathname, router, open, openAccount]);

  return null;
}
