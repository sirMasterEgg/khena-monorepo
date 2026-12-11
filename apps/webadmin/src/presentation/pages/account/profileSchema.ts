import { z } from "zod";

/** Panjang nama sama dengan backend (administrator: 2 sampai 255 karakter). */
export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .min(2, "Name must be at least 2 characters")
    .max(255, "Name must be at most 255 characters"),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
