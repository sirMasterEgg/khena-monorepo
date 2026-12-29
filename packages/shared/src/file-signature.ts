/** Byte awal yang cukup untuk mengenali semua tipe di bawah. */
export const FILE_SIGNATURE_BYTES = 16;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

const SIGNATURES: readonly { mime: string; matches: (bytes: Uint8Array) => boolean }[] = [
  { mime: "image/jpeg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  {
    mime: "image/png",
    matches: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  { mime: "image/gif", matches: (b) => startsWith(b, ascii("GIF8")) },
  {
    mime: "image/webp",
    matches: (b) => startsWith(b, ascii("RIFF")) && startsWith(b, ascii("WEBP"), 8),
  },
  { mime: "application/pdf", matches: (b) => startsWith(b, ascii("%PDF")) },
  {
    // Kotak `ftyp` juga dipakai MOV, M4V, HEIC, AVIF, dan 3GP: hanya merek MP4 yang diterima.
    mime: "video/mp4",
    matches: (b) =>
      startsWith(b, ascii("ftyp"), 4) &&
      ["isom", "iso2", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash"].some((brand) =>
        startsWith(b, ascii(brand), 8),
      ),
  },
  // DOC lama (OLE2) dan DOCX (ZIP): wadahnya sama dengan format lain, isi pastinya diperiksa backend.
  {
    mime: "application/x-cfb",
    matches: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  { mime: "application/zip", matches: (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]) },
];

/**
 * Tipe file dari magic byte, atau null kalau tidak dikenal. Dipakai browser supaya file palsu
 * ditolak sebelum diunggah (K73). BUKAN batas keamanan: backend selalu memeriksa ulang.
 */
export function detectFileSignature(head: Uint8Array): string | null {
  return SIGNATURES.find((signature) => signature.matches(head))?.mime ?? null;
}
