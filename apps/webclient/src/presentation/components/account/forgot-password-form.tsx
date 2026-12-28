"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { containerClient } from "@/container.client";
import { Button } from "@/presentation/components/ui/button";
import { FormField } from "@/presentation/components/ui/form-field";
import { useRequestPasswordReset } from "@/presentation/hooks/auth";
import { useCaptcha } from "@/presentation/hooks/use-captcha";
import { errorMessage } from "@/presentation/lib/error-message";

const schema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
});
type Values = z.infer<typeof schema>;

/**
 * Form lupa password (Fase 5 issue.md). Selalu menampilkan pesan sukses yang
 * sama setelah submit — baik email itu terdaftar atau tidak — supaya tidak
 * membocorkan email mana yang punya akun.
 */
export function ForgotPasswordForm() {
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  const captcha = useCaptcha("password_reset");
  const requestReset = useRequestPasswordReset();

  async function handleSubmit(values: Values) {
    setFormError(undefined);
    // redirectTo diperiksa backend terhadap trustedOrigins — wajib diturunkan
    // dari NEXT_PUBLIC_APP_URL (atau origin saat ini kalau env belum diisi),
    // jangan di-hardcode.
    const redirectTo = `${containerClient.config.appUrl}/reset-password`;
    try {
      const captchaToken = await captcha.getToken();
      await requestReset.mutateAsync({ email: values.email, redirectTo, captchaToken });
      setSubmitted(true);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  if (submitted) {
    return (
      <p className="text-sm text-muted">
        If that email is registered, we&apos;ve sent a reset link.
      </p>
    );
  }

  return (
    <form
      onFocus={captcha.preload}
      onSubmit={form.handleSubmit(handleSubmit)}
      noValidate
      className="space-y-6"
    >
      <FormField
        label="Email"
        type="email"
        {...form.register("email")}
        error={form.formState.errors.email?.message}
      />
      {formError ? <p className="text-xs text-danger">{formError}</p> : null}
      <div>
        <div ref={captcha.containerRef} />
        <Button
          type="submit"
          variant="dark"
          size="lg"
          className="w-full"
          disabled={form.formState.isSubmitting}
        >
          Send Reset Link
        </Button>
      </div>
    </form>
  );
}
