"use client";

import { useEffect } from "react";
import { containerClient } from "@/container.client";

/** Mencatat page.view dengan POLA route (mis. "/produk/[slug]"), bukan path berisi slug. */
export function PageView({ route }: { route: string }) {
  useEffect(() => {
    containerClient.logger.log("page.view", { route });
  }, [route]);
  return null;
}
