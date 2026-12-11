/**
 * Membawa pengguna ke error pertama yang TERLIHAT di dalam `root` (urutan tampil = urutan DOM):
 * input difokuskan, penanda error non-input (gambar, daftar centang) cukup digulir ke layar.
 * Panel tab yang tersembunyi dilewati, jadi panggil SETELAH tab berpindah dan error ter-render.
 */
export function revealFirstError(root: HTMLElement | null) {
  const candidates = root?.querySelectorAll<HTMLElement>(
    '[aria-invalid="true"], [data-field-error]',
  );
  const target = Array.from(candidates ?? []).find((el) => el.offsetParent !== null);
  if (!target) return;
  target.scrollIntoView({ block: "center" });
  if (target.matches("input, textarea")) target.focus({ preventScroll: true });
}
