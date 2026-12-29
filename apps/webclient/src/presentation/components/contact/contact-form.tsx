"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ChangeEvent } from "react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { sendInquiry } from "@/application/info/info.use-cases";
import { containerClient } from "@/container.client";
import { isInquiryFile, MAX_INQUIRY_ATTACHMENT_BYTES } from "@/domain/info/attachment-rules";
import { Icon } from "@/presentation/components/icon";
import { ICONS } from "@/presentation/components/icons";
import { Button } from "@/presentation/components/ui/button";
import { FormField } from "@/presentation/components/ui/form-field";
import { useCaptcha } from "@/presentation/hooks/use-captcha";
import { errorMessage } from "@/presentation/lib/error-message";
import { readFileHead } from "@/presentation/lib/file-head";
import { useToast } from "@/presentation/providers/toast-provider";

const contactFormSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required"),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
  phone: z.string().trim().min(1, "Phone number is required"),
  subject: z.string().trim().min(1, "Subject is required"),
  message: z.string().trim().min(1, "Message is required"),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

/** Form kontak — bagian 4.8 issue.md. */
export function ContactForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({ resolver: zodResolver(contactFormSchema) });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const { toast } = useToast();
  const captcha = useCaptcha("contact");

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const selected = input.files?.[0];
    if (!selected) return;

    if (selected.size > MAX_INQUIRY_ATTACHMENT_BYTES) {
      setFileError("File must be 5 MB or smaller");
      input.value = "";
      return;
    }

    if (!isInquiryFile(await readFileHead(selected), selected.name)) {
      setFileError("File must be a PDF, DOC, DOCX, JPG, or PNG");
      input.value = "";
      return;
    }

    setFileError(undefined);
    setFile(selected);
  }

  async function onSubmit(values: ContactFormValues) {
    try {
      const captchaToken = await captcha.getToken();
      await sendInquiry(
        containerClient.inquiries,
        {
          name: values.fullName,
          email: values.email,
          phone: values.phone,
          subject: values.subject,
          message: values.message,
          attachment: file ?? undefined,
        },
        captchaToken,
      );
    } catch (error) {
      toast(errorMessage(error));
      return;
    }
    toast("Your message has been sent.");
    reset();
    setFile(null);
  }

  return (
    <form
      onFocus={captcha.preload}
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-6"
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <FormField label="Full Name" {...register("fullName")} error={errors.fullName?.message} />
        <FormField
          label="Email Address"
          type="email"
          {...register("email")}
          error={errors.email?.message}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <FormField
          label="Phone Number"
          type="tel"
          {...register("phone")}
          error={errors.phone?.message}
        />
        <FormField label="Subject" {...register("subject")} error={errors.subject?.message} />
      </div>

      <FormField
        as="textarea"
        label="Your Message"
        rows={5}
        {...register("message")}
        error={errors.message?.message}
      />

      <div>
        <p className="mb-2 block text-xs uppercase tracking-label text-muted">Attachment</p>
        {file ? (
          <div className="flex items-center gap-3 text-sm">
            <span>{file.name}</span>
            <button
              type="button"
              aria-label="Remove attachment"
              onClick={() => setFile(null)}
              className="text-muted hover:text-ink"
            >
              <Icon icon={ICONS.close} className="size-3.5" />
            </button>
          </div>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs uppercase tracking-label underline underline-offset-4">
            <Icon icon={ICONS.fileUpload} className="size-3.5" />
            Attach File
            <input
              type="file"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>
        )}
        <p className={`mt-1 text-xs ${fileError ? "text-danger" : "text-muted"}`}>
          {fileError ?? "Optional — image, PDF, max 5 MB"}
        </p>
      </div>

      <div>
        <div ref={captcha.containerRef} />
        <Button type="submit" variant="dark" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Sending…" : "Send Message"}
        </Button>
      </div>
    </form>
  );
}
