"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Icon } from "@/presentation/components/icon";
import { ICONS } from "@/presentation/components/icons";
import { Button } from "@/presentation/components/ui/button";
import { Drawer } from "@/presentation/components/ui/drawer";
import { FormField } from "@/presentation/components/ui/form-field";
import { RemoteImage } from "@/presentation/components/ui/remote-image";
import { useCaptcha } from "@/presentation/hooks/use-captcha";
import { useSavedProducts } from "@/presentation/hooks/use-saved-products";
import { errorMessage } from "@/presentation/lib/error-message";
import { formatIDR } from "@/presentation/lib/format";
import { passwordSchema } from "@/presentation/lib/password-rules";
import { useAuth } from "@/presentation/providers/auth-provider";
import { useToast } from "@/presentation/providers/toast-provider";
import { useUi } from "@/presentation/providers/ui-provider";

type GuestMode = "signin" | "register";

const signInSchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
type SignInValues = z.infer<typeof signInSchema>;

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be between 2 and 255 characters")
    .max(255, "Name must be between 2 and 255 characters"),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
  password: passwordSchema,
  phone: z
    .string()
    .trim()
    .max(20, "Enter a valid phone number")
    .regex(/^\+?[0-9][0-9 -]{6,18}$/, "Enter a valid phone number"),
});
type RegisterValues = z.infer<typeof registerSchema>;

/** Account drawer — sign in / register lewat sesi better-auth (ISSUE-17). */
export function AccountDrawer() {
  const { isOpen, close, accountMode } = useUi();
  const open = isOpen("account");
  const { user, signIn, signUp, signOut } = useAuth();
  const { toast } = useToast();
  const {
    products: savedProducts,
    isLoading: savedLoading,
    isError: savedError,
    hasMore: savedHasMore,
    isLoadingMore: savedLoadingMore,
    loadMore: loadMoreSaved,
  } = useSavedProducts();

  const [mode, setMode] = useState<GuestMode>("signin");
  const signInCaptcha = useCaptcha("sign_in");
  const signUpCaptcha = useCaptcha("sign_up");
  const [formError, setFormError] = useState<string | undefined>();

  const signInForm = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });
  const registerForm = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  // Form di-reset setiap drawer dibuka — bagian 3.4 issue.md. Dibungkus
  // queueMicrotask supaya setState terjadi di dalam callback, bukan langsung
  // di badan efek.
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setMode(accountMode);
      setFormError(undefined);
      signInForm.reset();
      registerForm.reset();
    });
  }, [open, accountMode, signInForm.reset, registerForm.reset]);

  async function handleSignIn(values: SignInValues) {
    setFormError(undefined);
    let captchaToken: string;
    try {
      captchaToken = await signInCaptcha.getToken();
    } catch (error) {
      setFormError(errorMessage(error));
      return;
    }
    const result = await signIn(values.email, values.password, captchaToken);
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    toast("Signed in successfully.");
    close();
  }

  async function handleRegister(values: RegisterValues) {
    setFormError(undefined);
    let captchaToken: string;
    try {
      captchaToken = await signUpCaptcha.getToken();
    } catch (error) {
      setFormError(errorMessage(error));
      return;
    }
    const result = await signUp({ ...values, captchaToken });
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    // Backend: autoSignIn === true + requireEmailVerification === false, jadi
    // begitu signUp sukses user sudah punya sesi — sama seperti sign in.
    // (Kalau verifikasi email diaktifkan nanti — Fase 7 issue.md — alur ini
    // perlu layar konfirmasi lagi.)
    toast("Account created — welcome to Khena.");
    close();
  }

  async function handleSignOut() {
    await signOut();
    toast("Signed out.");
    close();
  }

  function switchMode(next: GuestMode) {
    setMode(next);
    setFormError(undefined);
  }

  return (
    <Drawer open={open} onClose={close} ariaLabel={user ? "Account" : "Sign In"}>
      <div className="flex items-center justify-between border-b border-ink p-6">
        <h2 className="font-display text-xl">{user ? "Your Account" : "Welcome to Khena"}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          <Icon icon={ICONS.close} className="size-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {user ? (
          <div>
            <div className="flex items-center gap-4">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-lg text-cream">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <div>
                <p className="text-sm">{user.name}</p>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
            </div>

            <div className="mt-10">
              <h3 className="text-xs uppercase tracking-label text-muted">Saved Pieces</h3>
              {savedLoading ? (
                <p className="mt-3 text-sm text-muted">Loading your saved pieces…</p>
              ) : savedError ? (
                <p className="mt-3 text-sm text-muted">
                  Saved pieces are unavailable right now. Please try again shortly.
                </p>
              ) : savedProducts.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Pieces you save will appear here.</p>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    {savedProducts.map((product) => (
                      <Link
                        key={product.id}
                        href={`/product/${product.sku}`}
                        onClick={close}
                        className="block"
                      >
                        {/* RemoteImage memakai `fill` — pembungkusnya wajib relative + overflow-hidden. */}
                        <div className="relative aspect-square overflow-hidden bg-warm">
                          <RemoteImage
                            src={product.image}
                            alt={product.name}
                            label={product.name}
                            sizes="(min-width: 640px) 20vw, 40vw"
                          />
                        </div>
                        <p className="mt-2 text-xs">{product.name}</p>
                        <p className="text-xs text-muted">
                          {formatIDR(product.priceAfterDiscount)}
                        </p>
                      </Link>
                    ))}
                  </div>
                  {savedHasMore ? (
                    <Button
                      className="mt-4 w-full"
                      onClick={loadMoreSaved}
                      disabled={savedLoadingMore}
                    >
                      {savedLoadingMore ? "Loading…" : "Load More"}
                    </Button>
                  ) : null}
                </>
              )}
            </div>

            <div className="mt-10 space-y-3 border-t border-hairline pt-6 text-sm">
              <Link
                href="/account"
                onClick={close}
                className="block transition-colors duration-300 ease-brand hover:text-accent"
              >
                View Account
              </Link>
            </div>

            <Button variant="dark" className="mt-10 w-full" onClick={handleSignOut}>
              Sign Out
            </Button>
          </div>
        ) : mode === "signin" ? (
          <form
            onFocus={signInCaptcha.preload}
            onSubmit={signInForm.handleSubmit(handleSignIn)}
            noValidate
            className="space-y-6"
          >
            <FormField
              label="Email"
              type="email"
              {...signInForm.register("email")}
              error={signInForm.formState.errors.email?.message}
            />
            <FormField
              label="Password"
              type="password"
              {...signInForm.register("password")}
              error={signInForm.formState.errors.password?.message}
            />
            {formError ? <p className="text-xs text-danger">{formError}</p> : null}
            <div>
              <div ref={signInCaptcha.containerRef} />
              <Button
                type="submit"
                variant="dark"
                size="lg"
                className="w-full"
                disabled={signInForm.formState.isSubmitting}
              >
                Sign In
              </Button>
            </div>
            <p className="text-center text-xs text-muted">
              <Link href="/forgot-password" onClick={close} className="underline">
                Forgot password?
              </Link>
            </p>
            <p className="text-center text-xs text-muted">
              New to Khena?{" "}
              <button type="button" className="underline" onClick={() => switchMode("register")}>
                Create an account
              </button>
            </p>
          </form>
        ) : (
          <form
            onFocus={signUpCaptcha.preload}
            onSubmit={registerForm.handleSubmit(handleRegister)}
            noValidate
            className="space-y-6"
          >
            <FormField
              label="Full Name"
              {...registerForm.register("name")}
              error={registerForm.formState.errors.name?.message}
            />
            <FormField
              label="Email"
              type="email"
              {...registerForm.register("email")}
              error={registerForm.formState.errors.email?.message}
            />
            <FormField
              label="Phone"
              type="tel"
              {...registerForm.register("phone")}
              error={registerForm.formState.errors.phone?.message}
            />
            <FormField
              label="Password"
              type="password"
              {...registerForm.register("password")}
              error={registerForm.formState.errors.password?.message}
            />
            {formError ? <p className="text-xs text-danger">{formError}</p> : null}
            <div>
              <div ref={signUpCaptcha.containerRef} />
              <Button
                type="submit"
                variant="dark"
                size="lg"
                className="w-full"
                disabled={registerForm.formState.isSubmitting}
              >
                Create Account
              </Button>
            </div>
            <p className="text-center text-xs text-muted">
              Already have an account?{" "}
              <button type="button" className="underline" onClick={() => switchMode("signin")}>
                Sign in
              </button>
            </p>
          </form>
        )}
      </div>
    </Drawer>
  );
}
