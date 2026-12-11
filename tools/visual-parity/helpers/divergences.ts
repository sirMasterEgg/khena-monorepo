import type { Page } from "@playwright/test";
import type { ParityTarget } from "./apps";

/**
 * Perbedaan tampilan app baru vs app lama yang DISETUJUI owner (K31). Setiap entri wajib menyebut
 * nomor keputusan owner. Jangan menambah entri tanpa keputusan owner.
 */
export type OldAppPatch =
  /** Ganti teks node yang isinya (setelah trim) persis `text`. */
  | { decision: string; scope: string; kind: "replace"; text: string; with: string }
  /** Sembunyikan `closest(selector)` dari node teks yang memuat `contains`. */
  | { decision: string; scope: string; kind: "hide"; contains: string; closest: string }
  /** CSS tambahan khusus app lama. */
  | { decision: string; kind: "css"; css: string };

/** Diterapkan ke app LAMA saja, sebelum script halaman berjalan, dan diulang setiap DOM berubah. */
export const OLD_APP_PATCHES: OldAppPatch[] = [
  // Lonceng lama selalu bertitik merah; yang baru hanya saat ada notifikasi belum dibaca (instruksi 20).
  {
    decision: "K38",
    kind: "css",
    css: "header .mantine-Indicator-indicator{display:none!important}",
  },
  // Sidebar: grup SETTING backpanel lama (lima item) menjadi satu item "Settings" (instruksi 19).
  { decision: "K36", scope: "nav", kind: "replace", text: "General", with: "Settings" },
  {
    decision: "K36",
    scope: "nav",
    kind: "hide",
    contains: "Payments",
    closest: ".mantine-NavLink-root",
  },
  {
    decision: "K36",
    scope: "nav",
    kind: "hide",
    contains: "Integrations",
    closest: ".mantine-NavLink-root",
  },
  {
    decision: "K36",
    scope: "nav",
    kind: "hide",
    contains: "Shipping & Returns",
    closest: ".mantine-NavLink-root",
  },
  {
    decision: "K36",
    scope: "nav",
    kind: "hide",
    contains: "Users & Roles",
    closest: ".mantine-NavLink-root",
  },
];

/** Elemen yang HANYA ada di app baru: disembunyikan di kedua target supaya sisa halaman tetap dibanding. */
export const NEW_ONLY_SELECTORS: { decision: string; selector: string }[] = [
  // Menu "Departments & Types" (keputusan owner instruksi 16) tidak ada di backpanel lama.
  { decision: "16", selector: 'a[href="/jobs/references"]' },
];

export const NEW_ONLY_CSS = `${NEW_ONLY_SELECTORS.map((s) => s.selector).join(",")}{display:none!important}`;

/** Panggil SEBELUM page.goto. */
export async function applyDivergences(page: Page, target: ParityTarget): Promise<void> {
  if (target === "old") await page.addInitScript(patchOldApp, OLD_APP_PATCHES);
}

/** Berjalan di browser app lama. Hanya mengubah teks atau `style.display`, tidak menghapus node (aman untuk React). */
function patchOldApp(patches: OldAppPatch[]): void {
  const run = () => {
    for (const p of patches) {
      if (p.kind === "css") continue;
      for (const root of document.querySelectorAll(p.scope)) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const value = node.nodeValue ?? "";
          if (p.kind === "replace" && value.trim() === p.text) {
            node.nodeValue = value.replace(p.text, p.with);
          } else if (p.kind === "hide" && value.includes(p.contains)) {
            const el = node.parentElement?.closest(p.closest);
            if (el instanceof HTMLElement) el.style.setProperty("display", "none", "important");
          }
        }
      }
    }
  };
  const start = () => {
    const css = patches.flatMap((p) => (p.kind === "css" ? [p.css] : [])).join("\n");
    if (css) {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.appendChild(style);
    }
    run();
    new MutationObserver(run).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
}
