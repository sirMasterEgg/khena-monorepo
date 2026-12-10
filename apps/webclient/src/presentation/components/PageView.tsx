"use client";

import { useParams, usePathname } from "next/navigation";
import { useEffect } from "react";
import { containerClient } from "@/container.client";

/** `/product/abc` + `{ sku: "abc" }` → `/product/[sku]`: yang dicatat adalah POLA route, bukan path berisi slug. */
export function routePattern(
  pathname: string,
  params: Record<string, string | string[] | undefined>,
): string {
  let pattern = pathname;
  for (const [key, value] of Object.entries(params)) {
    const raw = Array.isArray(value) ? value.join("/") : value;
    if (raw) pattern = pattern.replace(raw, `[${key}]`);
  }
  return pattern;
}

/** Mencatat `page.view` untuk setiap perpindahan route; dipasang sekali di AppProviders. */
export function PageView() {
  const pathname = usePathname();
  const params = useParams();
  const route = routePattern(pathname, params);
  useEffect(() => {
    containerClient.logger.log("page.view", { route });
  }, [route]);
  return null;
}
