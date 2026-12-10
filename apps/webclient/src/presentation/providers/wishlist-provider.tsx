"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { isAppError } from "@/application/shared/app-error";
import { containerClient } from "@/container.client";
import { useAuth } from "@/presentation/providers/auth-provider";
import { useToast } from "@/presentation/providers/toast-provider";
import { useUi } from "@/presentation/providers/ui-provider";

/** Hasil `toggle`, dipakai WishlistButton untuk memilih animasi. */
export type WishlistToggleOutcome = "saved" | "removed" | "signin-required";

interface WishlistContextValue {
  savedSkus: string[];
  isSaved: (sku: string) => boolean;
  toggle: (sku: string) => WishlistToggleOutcome;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

const wishlist = containerClient.wishlist;

/**
 * Query key wishlist. `userId` ikut masuk key supaya wishlist user lama tidak pernah terlihat oleh
 * user berikutnya, jadi cache tidak perlu dibersihkan manual saat sign out.
 */
export const wishlistSkusKey = (userId: string | null) => ["wishlist", "skus", userId] as const;
export const wishlistListKey = (userId: string | null) => ["wishlist", "list", userId] as const;

/** Prefix untuk invalidate kedua query sekaligus setelah mutasi. */
const WISHLIST_KEY_PREFIX = ["wishlist"] as const;

function wishlistErrorMessage(error: unknown): string {
  if (isAppError(error)) {
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    // 400/404 berarti produk sudah tidak ada; mencoba lagi tidak membantu.
    if (error.status === 400 || error.status === 404) return "This piece is no longer available.";
  }
  return "Could not update your wishlist. Please try again.";
}

/**
 * Wishlist user. Sumber kebenaran ada di server; tidak ada penyimpanan lokal. Tamu yang menekan
 * tombol wishlist diarahkan ke drawer sign in.
 */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { open } = useUi();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;
  const skusKey = wishlistSkusKey(userId);

  // Wishlist versi lama disimpan di localStorage ("khena.wishlist.*"); data itu tidak pernah
  // dibaca lagi, jadi dibersihkan sekali supaya tidak menumpuk di browser user.
  useEffect(() => {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("khena.wishlist.")) window.localStorage.removeItem(key);
      }
    } catch {
      // localStorage bisa diblokir (private mode); ini hanya bersih-bersih.
    }
  }, []);

  const { data: savedSkus = [] } = useQuery({
    queryKey: skusKey,
    // Tamu tidak punya wishlist server: jangan menembak endpoint yang pasti 401.
    enabled: userId !== null,
    queryFn: ({ signal }) => wishlist.listAllSkus(signal),
  });

  const addMutation = useMutation({
    mutationFn: (sku: string) => wishlist.add(sku),
    meta: { action: "wishlist.add" },
    onMutate: async (sku) => {
      await queryClient.cancelQueries({ queryKey: skusKey });
      const previous = queryClient.getQueryData<string[]>(skusKey);
      queryClient.setQueryData<string[]>(skusKey, (current = []) =>
        current.includes(sku) ? current : [...current, sku],
      );
      return { previous };
    },
    onError: (error, _sku, context) => {
      // `previous` bisa undefined bila query belum pernah sukses; onSettled mengambil ulang.
      queryClient.setQueryData(skusKey, context?.previous);
      toast(wishlistErrorMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: WISHLIST_KEY_PREFIX });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (sku: string) => wishlist.remove(sku),
    meta: { action: "wishlist.remove" },
    onMutate: async (sku) => {
      await queryClient.cancelQueries({ queryKey: skusKey });
      const previous = queryClient.getQueryData<string[]>(skusKey);
      queryClient.setQueryData<string[]>(skusKey, (current = []) =>
        current.filter((saved) => saved !== sku),
      );
      return { previous };
    },
    onError: (error, _sku, context) => {
      queryClient.setQueryData(skusKey, context?.previous);
      toast(wishlistErrorMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: WISHLIST_KEY_PREFIX });
    },
  });

  const isSaved = useCallback((sku: string) => savedSkus.includes(sku), [savedSkus]);

  const toggle = useCallback(
    (sku: string): WishlistToggleOutcome => {
      if (!user) {
        open("account");
        toast("Sign in to save pieces.");
        return "signin-required";
      }
      if (savedSkus.includes(sku)) {
        removeMutation.mutate(sku);
        return "removed";
      }
      addMutation.mutate(sku);
      return "saved";
    },
    [user, savedSkus, open, toast, addMutation, removeMutation],
  );

  const value = useMemo<WishlistContextValue>(
    () => ({ savedSkus, isSaved, toggle }),
    [savedSkus, isSaved, toggle],
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist harus dipakai di dalam <WishlistProvider>");
  return ctx;
}
