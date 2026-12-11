import { z } from "zod";

export const catalogueSchema = z.object({
  edition: z
    .string()
    .trim()
    .min(1, "Edition is required")
    .max(100, "Edition must be 100 characters or fewer"),
});

export type CatalogueFormData = z.infer<typeof catalogueSchema>;
