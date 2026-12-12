import type { Page } from "@playwright/test";
import type { ParityTarget } from "./apps";

/**
 * Perbedaan tampilan app baru vs app lama yang DISETUJUI owner (K31). Setiap entri wajib menyebut
 * nomor keputusan owner. Jangan menambah entri tanpa keputusan owner.
 */
export type OldAppPatch =
  /** Ganti teks node yang isinya (setelah trim) persis `text`; `path` (regex) membatasi ke halaman tertentu. */
  | { decision: string; scope: string; kind: "replace"; text: string; with: string; path?: string }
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
  {
    decision: "K32",
    scope: "footer",
    kind: "replace",
    text: "Join our list and receive 10% off your first order, plus early access to new pieces.",
    with: "Join our list for early access to new pieces.",
  },
  {
    decision: "K32",
    scope: "body",
    kind: "hide",
    contains: "away from complimentary delivery",
    closest: "div.border-b",
  },
  {
    decision: "K32",
    scope: "body",
    kind: "hide",
    contains: "unlocked complimentary",
    closest: "div.border-b",
  },
  // PDP website lama tidak dibungkus <main>, jadi scope-nya body.
  {
    decision: "K32",
    scope: "body",
    kind: "hide",
    contains: "Pickup available at Indonesia Store",
    closest: "p",
  },
  {
    decision: "K33",
    scope: "body",
    kind: "replace",
    text: "Sold out — join the waitlist below",
    with: "Sold out",
  },
  { decision: "K33", scope: "body", kind: "replace", text: "Join the Waitlist", with: "Sold Out" },
  // Angka stok per varian diberi label yang jujur (instruksi 26). Scope dibatasi supaya badge status dan
  // pilihan filter dengan teks serupa tidak ikut berubah.
  {
    decision: "K50",
    scope: ".mantine-Card-root > .mantine-Group-root > p",
    kind: "replace",
    text: "Out of Stock",
    with: "Variants out of stock",
  },
  {
    decision: "K50",
    scope: ".mantine-Card-root > .mantine-Group-root > p",
    kind: "replace",
    text: "Running Low",
    with: "Variants running low",
  },
  {
    decision: "K50",
    scope: "main",
    kind: "replace",
    text: "Out of stock products",
    with: "Variants out of stock",
  },
  {
    decision: "K50",
    scope: "main",
    kind: "replace",
    text: "Low stock products",
    with: "Variants running low",
  },
  {
    decision: "K50",
    scope: '[id^="cat-"], main .mantine-SimpleGrid-root',
    kind: "replace",
    text: "Running low",
    with: "Variants running low",
  },
  // Statistik customer dihitung dari order completed (instruksi 26). Daftar: kolom ke-3 dari 7.
  {
    decision: "K52",
    scope: ".mantine-Table-thead tr:has(> th:nth-child(7)) > th:nth-child(3)",
    kind: "replace",
    text: "Orders",
    with: "Completed Orders",
  },
  // Detail: hanya tile berikon keranjang (tile "Total Orders" di halaman Orders berikon lain).
  {
    decision: "K52",
    scope: ".mantine-Card-root:has(.tabler-icon-shopping-cart) > .mantine-Group-root > p",
    kind: "replace",
    text: "Total Orders",
    with: "Completed Orders",
  },
  // Keterangan di bawah Lifetime Value disembunyikan (NEW_ONLY), tetapi jarak di bawah angkanya tetap
  // ada di app baru karena tile punya subtitle. `!important`: margin Mantine berupa style inline.
  {
    decision: "K52",
    kind: "css",
    css: ".mantine-Card-root:has(.tabler-icon-coin) > .mantine-Group-root + p { margin-bottom: var(--mantine-spacing-xs) !important }",
  },
  // Invoice: catatan internal diganti catatan pengiriman pembeli (instruksi 26). Scope dibatasi ke area
  // cetak supaya label "Note" di halaman lain tidak ikut berubah.
  { decision: "K51", scope: ".print-area", kind: "replace", text: "Note", with: "Delivery notes:" },
  // Teks backpanel lama yang berbahasa Indonesia diterjemahkan (instruksi 27).
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Jadwal pengiriman mingguan",
    with: "Weekly delivery schedule",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Rentang minggu ditampilkan",
    with: "Displayed week range",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "hari terlambat",
    with: "days late",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: 'Belum ada material type. Klik "Add material type" untuk memulai.',
    with: 'No material types yet. Click "Add material type" to get started.',
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Balasan dikirim di luar sistem ini (mis. lewat email). Tombol ini hanya mencatat kapan pesan ditandai sudah dibalas.",
    with: "Replies are sent outside this system (e.g. by email). This button only records when the message was marked as replied.",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Kemarin",
    with: "Yesterday",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: 'Klik "Start processing" dulu sebelum item bisa ditandai packed.',
    with: 'Click "Start processing" before items can be marked as packed.',
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Tandai semua item sebagai packed untuk lanjut ke Review.",
    with: "Mark all items as packed to continue to Review.",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Lengkapi alamat & item",
    with: "Complete the address & items",
  },
  {
    decision: "K54",
    scope: "main",
    kind: "replace",
    text: "Ongkir final dihitung ulang server saat order dibuat.",
    with: "Final shipping is recalculated when the order is created.",
  },
  {
    decision: "K54",
    scope: '[role="dialog"]',
    kind: "replace",
    text: "File CSV",
    with: "CSV file",
  },
  {
    decision: "K54",
    scope: '[role="dialog"]',
    kind: "replace",
    text: "Header: sku,adjustment_type,quantity,reason. Maksimum 10 MB.",
    with: "Header: sku,adjustment_type,quantity,reason. Maximum 10 MB.",
  },
  // Sumbu grafik penjualan: akhiran jt/rb menjadi M/K (angka tetap format id-ID).
  {
    decision: "K54",
    scope: ".recharts-wrapper",
    kind: "replace",
    text: "Rp 2,5jt",
    with: "Rp 2,5M",
  },
  {
    decision: "K54",
    scope: ".recharts-wrapper",
    kind: "replace",
    text: "Rp 5jt",
    with: "Rp 5M",
  },
  {
    decision: "K54",
    scope: ".recharts-wrapper",
    kind: "replace",
    text: "Rp 7,5jt",
    with: "Rp 7,5M",
  },
  {
    decision: "K54",
    scope: ".recharts-wrapper",
    kind: "replace",
    text: "Rp 10jt",
    with: "Rp 10M",
  },
  // Label dan subjudul yang salah (instruksi 27).
  {
    decision: "K50",
    scope: "main",
    kind: "replace",
    text: "Already replied",
    with: "Mark as replied",
  },
  {
    decision: "K50",
    path: "/categories/new$",
    scope: "main",
    kind: "replace",
    text: "Create a new categories and curate the products that define it.",
    with: "Create a new category and curate the products that define it.",
  },
  {
    decision: "K50",
    path: "/categories/[^/]+/edit$",
    scope: "main",
    kind: "replace",
    text: "Create a new categories and curate the products that define it.",
    with: "Update this category's details and visibility.",
  },
  {
    decision: "K50",
    scope: "main",
    kind: "replace",
    text: "Create a new collections and curate the products that define it.",
    with: "Create a new collection and curate the products that define it.",
  },
];

// K50 (instruksi 26): backpanel lama mencetak tanggal order sebagai ISO mentah di dashboard dan string
// actor di Stocks; app baru memformatnya. Teksnya satu node dengan data lain, jadi tidak dipatch di sini:
// fixtures/old (dashboard-full, stocks-full) berisi teks yang sudah terformat supaya halaman tetap
// dibanding utuh. Pemformatannya sendiri diuji e2e webadmin.

/** Elemen yang HANYA ada di app baru: disembunyikan di kedua target supaya sisa halaman tetap dibanding. */
export const NEW_ONLY_SELECTORS: { decision: string; selector: string }[] = [
  // Menu "Departments & Types" (keputusan owner instruksi 16) tidak ada di backpanel lama.
  { decision: "16", selector: 'a[href="/jobs/references"]' },
  // Menu "Care Instructions" (instruksi 25); juga tautan yang sama di editor produk.
  { decision: "K49", selector: 'a[href="/care-instructions"]' },
  // Section "Change Password" di tab Profile /account (instruksi 24): website lama tidak punya.
  { decision: "K48", selector: '[data-testid="account-change-password"]' },
  // Tab Catalogue di halaman Pages (Mantine merender id "<uid>-tab-catalogue").
  { decision: "K34", selector: '[id$="-tab-catalogue"]' },
  // Keterangan "From completed orders" di daftar dan detail customer (instruksi 26).
  { decision: "K52", selector: '[data-testid="ltv-note"]' },
];

export const NEW_ONLY_CSS = `${NEW_ONLY_SELECTORS.map((s) => s.selector).join(",")}{display:none!important}`;

/** Panggil SEBELUM page.goto. */
export async function applyDivergences(page: Page, target: ParityTarget): Promise<void> {
  if (target === "old") await page.addInitScript(patchOldApp, OLD_APP_PATCHES);
}

/**
 * Berjalan di browser app lama. Hanya mengubah teks atau `style.display`, tidak menghapus node (aman
 * untuk React). Elemen baru diubah SETELAH di-hydrate: mengganti teks HTML server lebih dulu membuat
 * hydration gagal, seluruh halaman dirender ulang di client, dan klik/isian awal test hilang.
 */
function patchOldApp(patches: OldAppPatch[]): void {
  // React menempelkan properti `__reactProps$…` pada elemen yang sudah di-hydrate atau dibuat client.
  const hydrated = (el: Element | null) =>
    el !== null && Object.keys(el).some((key) => key.startsWith("__reactProps$"));
  const run = () => {
    for (const p of patches) {
      if (p.kind === "css") continue;
      if (p.kind === "replace" && p.path && !new RegExp(p.path).test(location.pathname)) continue;
      for (const root of document.querySelectorAll(p.scope)) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const value = node.nodeValue ?? "";
          if (!hydrated(node.parentElement)) continue;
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
    // Selesainya hydration tidak mengubah DOM, jadi tidak tertangkap MutationObserver.
    setInterval(run, 50);
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
}
