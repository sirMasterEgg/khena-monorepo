import { z } from "zod";

// Wajib identik dengan UserAccountPolicy backend (8-128 karakter, huruf dan angka) supaya user tidak lolos
// di client lalu ditolak server dengan kalimat yang berbeda.
export const PASSWORD_MESSAGE =
  "password must be at least 8 characters and contain a letter and a number";

export const passwordSchema = z
  .string()
  .min(8, PASSWORD_MESSAGE)
  .max(128, PASSWORD_MESSAGE)
  .regex(/[a-zA-Z]/, PASSWORD_MESSAGE)
  .regex(/[0-9]/, PASSWORD_MESSAGE);
