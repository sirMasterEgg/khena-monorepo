"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { containerClient } from "@/container.client";
import { FormField } from "../components/FormField";
import { useSignUp } from "../hooks/auth";
import { errorMessage } from "../lib/error-message";
import { emailSchema, nameSchema, passwordSchema, phoneSchema } from "../lib/schemas";

const schema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Konfirmasi password tidak sama",
  });
type Values = z.infer<typeof schema>;

export function SignUpView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = containerClient.auth.useSession();
  const signUp = useSignUp();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const next = params.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
  useEffect(() => {
    if (user) router.replace("/akun");
  }, [user, router]);

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      // autoSignIn aktif di backend: setelah daftar langsung login.
      await signUp.mutateAsync({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
      });
      router.push(target);
    } catch (error) {
      const message = errorMessage(error);
      if (message.includes("telepon")) setError("phone", { message });
      else if (message.includes("Email")) setError("email", { message });
      else setFormError(message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Daftar</h1>
      {formError && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          {formError}
        </p>
      )}
      <FormField
        label="Nama"
        autoComplete="name"
        error={errors.name?.message}
        {...register("name")}
      />
      <FormField
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <FormField
        label="Telepon"
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...register("phone")}
      />
      <FormField
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <FormField
        label="Konfirmasi password"
        type="password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register("confirm")}
      />
      <button
        type="submit"
        disabled={signUp.isPending}
        className="w-full rounded bg-stone-900 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {signUp.isPending ? "Memproses…" : "Daftar"}
      </button>
      <p className="text-sm">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="text-amber-700 underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
