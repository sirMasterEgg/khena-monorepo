/** Aturan murni akun pengguna webclient. */

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Buang spasi dan `-`. Awalan `0` dibiarkan. */
export function normalizePhone(phone: string): string {
  return phone.replace(/[\s-]/g, "");
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export function isValidPhone(phone: string): boolean {
  return /^\+?[0-9]{8,15}$/.test(normalizePhone(phone));
}

export function isValidName(name: string): boolean {
  const length = name.trim().length;
  return length >= 2 && length <= 255;
}

/** 8–128 karakter, minimal satu huruf dan satu angka. */
export function isAcceptablePassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[A-Za-z]/.test(password) &&
    /[0-9]/.test(password)
  );
}
