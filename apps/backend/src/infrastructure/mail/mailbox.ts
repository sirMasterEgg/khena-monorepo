export interface Mailbox {
  name?: string;
  email: string;
}

const ADDRESS = "[^<>\\s@,;]+@[^<>\\s@,;]+";
const NAMED = new RegExp(`^([^<>]*)<(${ADDRESS})>$`);
const BARE = new RegExp(`^${ADDRESS}$`);

/**
 * Memecah nilai MAIL_FROM (`Khena <no-reply@khena.co.id>` atau alamat saja). Dipanggil juga saat
 * config dibaca, supaya format salah ketahuan saat start, bukan saat email pertama dikirim.
 */
export function parseMailbox(value: string): Mailbox {
  const trimmed = value.trim();
  if (BARE.test(trimmed)) return { email: trimmed };

  const [, rawName, email] = NAMED.exec(trimmed) ?? [];
  if (!email) throw new Error('Invalid MAIL_FROM: expected "Name <email>" or "email"');
  const name = rawName?.trim().replace(/^"(.*)"$/, "$1");
  return name ? { name, email } : { email };
}
