"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { containerClient } from "@/container.client";
import { FormField } from "../components/FormField";
import { useSignIn } from "../hooks/auth";
import { emailSchema } from "../lib/schemas";

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password wajib diisi"),
});
type Values = z.infer<typeof schema>;

export function SignInView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = containerClient.auth.useSession();
  const signIn = useSignIn();
  const [failed, setFailed] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  const next = params.get("next");
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/akun";
  useEffect(() => {
    if (user) router.replace(target);
  }, [user, router, target]);

  async function onSubmit(values: Values) {
    setFailed(false);
    try {
      await signIn.mutateAsync(values);
      router.push(target);
    } catch {
      setFailed(true);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Masuk</h1>
      {failed && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          Email atau password salah
        </p>
      )}
      <FormField
        label="Email"
        type="email"
        autoComplete="username"
        error={errors.email?.message}
        {...register("email")}
      />
      <FormField
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <button
        type="submit"
        disabled={signIn.isPending}
        className="w-full rounded bg-stone-900 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {signIn.isPending ? "Memproses…" : "Masuk"}
      </button>
      <p className="text-sm">
        Belum punya akun?{" "}
        <Link href="/daftar" className="text-amber-700 underline">
          Daftar
        </Link>
      </p>
    </form>
  );
}
