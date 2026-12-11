import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect } from "@playwright/test";

// Backend e2e memakai MAILER_DRIVER=outbox: setiap email jadi satu file JSON di folder ini.
const OUTBOX = resolve(__dirname, "../../../backend/.mail-outbox");

export interface OutboxMail {
  to: string;
  subject: string;
  text: string;
}

function readMail(file: string): OutboxMail | null {
  try {
    return JSON.parse(readFileSync(join(OUTBOX, file), "utf8")) as OutboxMail;
  } catch {
    // Backend masih menulis file ini: dibaca lagi pada percobaan berikutnya.
    return null;
  }
}

/** Semua email ke `to`, terbaru lebih dulu (nama file diawali timestamp ISO, jadi urut leksikal). */
export function mailsTo(to: string): OutboxMail[] {
  let files: string[];
  try {
    files = readdirSync(OUTBOX).sort().reverse();
  } catch {
    return [];
  }
  return files.map(readMail).filter((mail): mail is OutboxMail => mail?.to === to);
}

/** Email terbaru ke `to` yang cocok `match`, menunggu sampai `timeoutMs` (pengiriman tidak di-await backend). */
export async function waitForMail(
  to: string,
  match: (mail: OutboxMail) => boolean = () => true,
  timeoutMs = 15_000,
): Promise<OutboxMail> {
  const find = () => mailsTo(to).find(match);
  // Pesan kegagalan sengaja tanpa isi email: tautan di dalamnya memuat token.
  await expect.poll(() => find() !== undefined, { timeout: timeoutMs }).toBe(true);
  const mail = find();
  if (!mail) throw new Error("email tidak ditemukan di outbox");
  return mail;
}
