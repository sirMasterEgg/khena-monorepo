import { z } from "zod";

/** Pola dari contract.md bagian 15. */
const PHONE_PATTERN = /^\+?[0-9][0-9 -]{6,18}$/;

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required").max(255, "At most 255 characters"),
  contactPerson: z.string().trim().max(255, "At most 255 characters"),
  // Opsional di form (string kosong OK), tapi kalau diisi harus valid.
  phone: z.union([
    z.literal(""),
    z
      .string()
      .trim()
      .max(20, "At most 20 characters")
      .regex(PHONE_PATTERN, "Enter a valid phone number"),
  ]),
  email: z.union([
    z.literal(""),
    z
      .string()
      .trim()
      .max(255, "At most 255 characters")
      .pipe(z.email("Enter a valid email address")),
  ]),
  note: z.string().trim(),
});

export type SupplierFormData = z.infer<typeof supplierSchema>;
