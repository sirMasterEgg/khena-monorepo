"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { containerClient } from "@/container.client";
import { useCaptcha } from "@/presentation/hooks/use-captcha";
import { errorMessage } from "@/presentation/lib/error-message";
import { useToast } from "@/presentation/providers/toast-provider";

const newsletterSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
});

type NewsletterValues = z.infer<typeof newsletterSchema>;

/**
 * Form email newsletter footer — bagian 3.2 issue.md. Belum tersambung ke
 * `POST /newsletter-subscribers` (ISSUE-15), untuk sekarang cukup toast.
 */
export function NewsletterForm() {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NewsletterValues>({ resolver: zodResolver(newsletterSchema) });

  const captcha = useCaptcha("newsletter");
  const subscribe = useMutation({
    mutationFn: async (email: string) =>
      containerClient.newsletter.subscribe(email, await captcha.getToken()),
    meta: { action: "newsletter.subscribe" },
    onSuccess: () => {
      toast("Thanks for subscribing to Khena.");
      reset();
    },
    onError: (error) => toast(errorMessage(error)),
  });

  function onSubmit(values: NewsletterValues) {
    subscribe.mutate(values.email);
  }

  return (
    <form onFocus={captcha.preload} onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6">
      <div className="flex items-end gap-2 border-b border-ink pb-2">
        <input
          type="email"
          placeholder="Your email address"
          aria-label="Email address"
          className="w-full border-0 bg-transparent py-2 text-sm outline-none placeholder:text-faint"
          {...register("email")}
        />
        <button
          type="submit"
          disabled={subscribe.isPending}
          className="shrink-0 text-xs uppercase tracking-button py-2"
        >
          Subscribe
        </button>
      </div>
      {errors.email ? <p className="mt-1 text-xs text-danger">{errors.email.message}</p> : null}
      <div ref={captcha.containerRef} />
    </form>
  );
}
