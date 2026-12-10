"use client";

import { useEffect, useState } from "react";
import { containerClient } from "@/container.client";
import { TextLink } from "@/presentation/components/ui/text-link";
import { useAuth } from "@/presentation/providers/auth-provider";

/**
 * Tautan "lihat order" di halaman /checkout/finish. Bookmark order (invoice + token pelacakan)
 * sudah disimpan saat checkout (`placeOrder`); di sini hanya dicek supaya tautan tampil kalau order
 * itu memang bisa dibuka di perangkat ini: bookmark ada, atau user login (endpoint `me`). Pembeli yang
 * membuka halaman ini tanpa keduanya tidak melihat tambahan apa pun.
 */
export function FinishOrderLink({ invoice }: { invoice: string }) {
  const { user } = useAuth();
  const [hasBookmark, setHasBookmark] = useState(false);

  useEffect(() => {
    setHasBookmark(containerClient.bookmarks.find(invoice) !== null);
  }, [invoice]);

  if (!hasBookmark && !user) return null;
  return (
    <TextLink href={`/account/orders/${encodeURIComponent(invoice)}`}>VIEW YOUR ORDER</TextLink>
  );
}
