import type { ComponentProps } from "react";

interface Props extends ComponentProps<"input"> {
  label: string;
  error?: string;
}

/** Input berlabel dengan pesan error; dipakai semua form. */
export function FormField({ label, error, id, ...rest }: Props) {
  const fieldId = id ?? `f-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div>
      <label htmlFor={fieldId} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        className="w-full rounded border border-stone-300 px-3 py-2 disabled:bg-stone-100"
        {...rest}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
