export const APP_NAME = "Khena Backpanel";

export const STATUS = [
  { label: "Published", value: "published" },
  { label: "Draft", value: "draft" },
] as const;

/** Opsi status produk di editor (nilai sama dengan enum API). */
export const STATUS_OPTIONS = [
  { label: "Published", value: "published" },
  { label: "Draft", value: "draft" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Archived", value: "archived" },
] as const;

export const VISIBILITY_OPTIONS = [
  { value: "visible", label: "Visible" },
  { value: "hidden", label: "Hidden" },
];

/** Palet brand terkunci di halaman Color (konstanta desain, bukan data backend). */
export const BRAND_COLOR = {
  name: "Brand",
  locked: true,
  colors: [
    { id: "1", name: "Primary Black", hex: "#121212" },
    { id: "2", name: "Canvas", hex: "#F9F8F4" },
    { id: "3", name: "Cream", hex: "#F4EFEA" },
    { id: "4", name: "Khaki Accent", hex: "#C58A6A" },
  ],
} as const;
