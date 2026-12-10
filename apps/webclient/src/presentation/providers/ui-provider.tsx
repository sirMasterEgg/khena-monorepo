"use client";

import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

export type OverlayKey = "cart" | "account" | "search" | "mobileMenu";

/** Tab awal drawer akun saat dibuka (redirect /daftar membuka tab register). */
export type AccountMode = "signin" | "register";

type UiContextValue = {
  openOverlay: OverlayKey | null;
  /** Mode awal drawer akun untuk pembukaan terakhir; direset ke "signin" oleh `open`. */
  accountMode: AccountMode;
  openAccount: (mode: AccountMode) => void;
  isOpen: (key: OverlayKey) => boolean;
  open: (key: OverlayKey) => void;
  close: () => void;
  toggle: (key: OverlayKey) => void;
};

const UiContext = createContext<UiContextValue | null>(null);

/**
 * State overlay global (cart/account/search/mobile menu) — bagian 2.7 issue.md.
 * Hanya satu overlay yang bisa terbuka pada satu waktu.
 */
export function UiProvider({ children }: { children: ReactNode }) {
  const [openOverlay, setOpenOverlay] = useState<OverlayKey | null>(null);
  const [accountMode, setAccountMode] = useState<AccountMode>("signin");

  const open = useCallback((key: OverlayKey) => {
    setAccountMode("signin");
    setOpenOverlay(key);
  }, []);
  const openAccount = useCallback((mode: AccountMode) => {
    setAccountMode(mode);
    setOpenOverlay("account");
  }, []);
  const close = useCallback(() => setOpenOverlay(null), []);
  const toggle = useCallback((key: OverlayKey) => {
    setOpenOverlay((current) => (current === key ? null : key));
  }, []);

  const value = useMemo<UiContextValue>(
    () => ({
      openOverlay,
      accountMode,
      openAccount,
      isOpen: (key: OverlayKey) => openOverlay === key,
      open,
      close,
      toggle,
    }),
    [openOverlay, accountMode, openAccount, open, close, toggle],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("useUi harus dipakai di dalam <UiProvider>");
  return ctx;
}
