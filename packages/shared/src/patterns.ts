/**
 * Pola validasi yang harus sama di backend (TypeBox `pattern`) dan frontend (`new RegExp`).
 * Berbentuk string supaya bisa dipakai keduanya.
 */
export const CHECKOUT_PHONE_PATTERN = "^\\+?[0-9\\s-]{8,20}$";
