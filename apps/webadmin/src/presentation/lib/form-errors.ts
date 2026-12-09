import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { isAppError } from "../../application/shared/app-error";

/**
 * Memetakan VALIDATION_ERROR backend (details: [{ path: "/name", message }]) ke field form.
 * Mengembalikan true kalau ada field yang berhasil dipetakan.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
): boolean {
  if (!isAppError(error) || error.code !== "VALIDATION_ERROR" || !Array.isArray(error.details))
    return false;
  let mapped = false;
  for (const issue of error.details) {
    if (typeof issue !== "object" || issue === null || !("path" in issue) || !("message" in issue))
      continue;
    const field = String(issue.path).replace(/^\//, "").replaceAll("/", ".");
    if (field) {
      setError(field as Path<T>, { type: "server", message: "Isian tidak valid" });
      mapped = true;
    }
  }
  return mapped;
}
