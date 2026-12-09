"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { containerClient } from "@/container.client";
import { FormField } from "../components/FormField";
import { useChangePassword, useSignOut, useUpdateProfile } from "../hooks/auth";
import { errorMessage } from "../lib/error-message";
import { nameSchema, passwordSchema, phoneSchema } from "../lib/schemas";

const profileSchema = z.object({ name: nameSchema, phone: phoneSchema });
type ProfileValues = z.infer<typeof profileSchema>;

const passwordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Password lama wajib diisi"),
    newPassword: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "Konfirmasi password tidak sama",
  });
type PasswordValues = z.infer<typeof passwordFormSchema>;

function ProfileForm({ name, email, phone }: { name: string; email: string; phone: string }) {
  const update = useUpdateProfile();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name, phone },
  });

  async function onSubmit(values: ProfileValues) {
    setStatus(null);
    try {
      await update.mutateAsync(values);
      setStatus({ ok: true, text: "Profil disimpan" });
    } catch (error) {
      const message = errorMessage(error);
      if (message.includes("telepon")) setError("phone", { message });
      else setStatus({ ok: false, text: message });
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-stone-200 p-4"
    >
      <h2 className="font-semibold">Profil</h2>
      <FormField label="Nama" error={errors.name?.message} {...register("name")} />
      <FormField label="Email" value={email} readOnly disabled />
      <FormField label="Telepon" type="tel" error={errors.phone?.message} {...register("phone")} />
      {status && (
        <p role="status" className={`text-sm ${status.ok ? "text-green-700" : "text-red-600"}`}>
          {status.text}
        </p>
      )}
      <button
        type="submit"
        disabled={update.isPending}
        className="rounded bg-stone-900 px-4 py-2 text-white disabled:opacity-60"
      >
        Simpan profil
      </button>
    </form>
  );
}

function PasswordForm() {
  const change = useChangePassword();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordValues>({ resolver: zodResolver(passwordFormSchema) });

  async function onSubmit(values: PasswordValues) {
    setStatus(null);
    try {
      await change.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        revokeOtherSessions: true,
      });
      setStatus({ ok: true, text: "Password diubah" });
      reset();
    } catch (error) {
      setStatus({ ok: false, text: errorMessage(error) });
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-stone-200 p-4"
    >
      <h2 className="font-semibold">Ganti password</h2>
      <FormField
        label="Password lama"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register("currentPassword")}
      />
      <FormField
        label="Password baru"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...register("newPassword")}
      />
      <FormField
        label="Konfirmasi password baru"
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register("confirm")}
      />
      {status && (
        <p role="status" className={`text-sm ${status.ok ? "text-green-700" : "text-red-600"}`}>
          {status.text}
        </p>
      )}
      <button
        type="submit"
        disabled={change.isPending}
        className="rounded bg-stone-900 px-4 py-2 text-white disabled:opacity-60"
      >
        Ganti password
      </button>
    </form>
  );
}

export function AccountView() {
  const router = useRouter();
  const { user, isPending } = containerClient.auth.useSession();
  const signOut = useSignOut();

  useEffect(() => {
    if (!isPending && !user) router.replace("/masuk?next=/akun");
  }, [isPending, user, router]);

  if (isPending || !user) return <p className="py-10 text-center text-stone-500">Memuat…</p>;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-bold">Akun</h1>
      <ProfileForm key={user.id} name={user.name} email={user.email} phone={user.phone} />
      <PasswordForm />
      <button
        type="button"
        onClick={async () => {
          containerClient.logger.log("auth.sign_out");
          await signOut.mutateAsync();
          router.push("/");
        }}
        className="rounded border border-stone-300 px-4 py-2"
      >
        Keluar
      </button>
    </div>
  );
}
