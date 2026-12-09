import { z } from "zod";

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 karakter")
  .max(255, "Nama maksimal 255 karakter");
export const emailSchema = z.email("Email tidak valid");
export const phoneSchema = z.string().regex(/^\+?[0-9\s-]{8,20}$/, "Nomor telepon tidak valid");
/** Sama dengan backend: 8–128 karakter, berisi huruf dan angka. */
export const passwordSchema = z
  .string()
  .min(8, "Password minimal 8 karakter")
  .max(128, "Password maksimal 128 karakter")
  .regex(/[A-Za-z]/, "Password harus berisi huruf")
  .regex(/[0-9]/, "Password harus berisi angka");
