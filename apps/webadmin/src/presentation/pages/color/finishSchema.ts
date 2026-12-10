import { z } from "zod";

/**
 * Skema nama material type ("Finish" di API). Body POST /finishes memakai key
 * `finish`, tapi di form field-nya bernama `name` — pemetaan itu dilakukan saat
 * submit, sama seperti pola di colorSchema.ts.
 */
export const finishSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Material type name must be at least 2 characters")
    .max(50, "Material type name must be at most 50 characters")
    // Menolak tag HTML/script sejak di client, jadi input berbahaya gagal
    // dengan pesan yang TERLIHAT, bukan gagal diam-diam di backend.
    .regex(/^[\p{L}\p{N} ._&/-]+$/u, "Only letters, numbers, spaces, and . _ & / - are allowed"),
});

export type FinishFormData = z.infer<typeof finishSchema>;
