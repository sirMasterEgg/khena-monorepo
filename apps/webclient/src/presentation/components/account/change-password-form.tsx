"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/presentation/components/ui/button";
import { FormField } from "@/presentation/components/ui/form-field";
import { passwordSchema } from "@/presentation/lib/password-rules";
import { useAuth } from "@/presentation/providers/auth-provider";
import { useToast } from "@/presentation/providers/toast-provider";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
type Values = z.infer<typeof schema>;

const EMPTY: Values = { currentPassword: "", newPassword: "", confirmPassword: "" };

/** Section ganti password di tab Profile (K48). Hanya ada di app baru: divergensi parity (K31). */
export function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const { toast } = useToast();
  const [formError, setFormError] = useState<string | undefined>();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  async function handleSubmit({ currentPassword, newPassword }: Values) {
    setFormError(undefined);
    const result = await changePassword({ currentPassword, newPassword });
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    toast("Password updated.");
    form.reset(EMPTY);
  }

  return (
    <section data-testid="account-change-password" className="mt-10">
      <h2 className="text-xs uppercase tracking-label text-muted">Change Password</h2>
      <form noValidate className="mt-4 space-y-6" onSubmit={form.handleSubmit(handleSubmit)}>
        <FormField
          label="Current Password"
          type="password"
          autoComplete="current-password"
          {...form.register("currentPassword")}
          error={form.formState.errors.currentPassword?.message}
        />
        <FormField
          label="New Password"
          type="password"
          autoComplete="new-password"
          {...form.register("newPassword")}
          error={form.formState.errors.newPassword?.message}
        />
        <FormField
          label="Confirm New Password"
          type="password"
          autoComplete="new-password"
          {...form.register("confirmPassword")}
          error={form.formState.errors.confirmPassword?.message}
        />
        {formError ? <p className="text-xs text-danger">{formError}</p> : null}
        <Button type="submit" variant="dark" disabled={form.formState.isSubmitting}>
          Update Password
        </Button>
      </form>
    </section>
  );
}
