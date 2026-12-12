import { EmptyStatePanel } from "./EmptyStatePanel";

/** Isi "Coming soon" backpanel lama, dipakai halaman placeholder dan tab Settings yang belum diisi (K22). */
export function ComingSoonPanel({ onBack }: { onBack?: () => void }) {
  return (
    <EmptyStatePanel
      title="Coming soon"
      text="This page is being prepared and will be available soon."
      onBack={onBack}
    />
  );
}
