import { Badge } from "@mantine/core";

const COLORS: Record<string, string> = {
  published: "green",
  draft: "gray",
  archived: "orange",
  visible: "green",
  hidden: "gray",
  pending: "yellow",
  processing: "blue",
  shipped: "cyan",
  completed: "green",
  cancelled: "red",
  unpaid: "yellow",
  paid: "green",
  expired: "gray",
  failed: "red",
};

const LABELS: Record<string, string> = {
  published: "Dipublikasikan",
  draft: "Draft",
  archived: "Diarsipkan",
  visible: "Tampil",
  hidden: "Disembunyikan",
  pending: "Menunggu",
  processing: "Diproses",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  unpaid: "Belum dibayar",
  paid: "Lunas",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};

export function StatusBadge({ value }: { value: string }) {
  return <Badge color={COLORS[value] ?? "gray"}>{LABELS[value] ?? value}</Badge>;
}

export const statusLabel = (value: string): string => LABELS[value] ?? value;
