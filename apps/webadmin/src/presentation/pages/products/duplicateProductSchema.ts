import { z } from "zod";

export const duplicateProductSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200, "Name is too long"),
  baseSku: z
    .string()
    .trim()
    .min(1, "Base SKU is required")
    .max(40, "Base SKU is too long")
    .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, "Use letters, numbers, and dashes only"),
});

export type DuplicateProductFormData = z.infer<typeof duplicateProductSchema>;
