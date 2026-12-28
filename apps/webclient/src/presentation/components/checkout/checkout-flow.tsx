"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CHECKOUT_PHONE_PATTERN, type PromoValidationResultDto } from "@khena/shared";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { placeOrder, quoteShipping } from "@/application/order/order.use-cases";
import { containerClient } from "@/container.client";
import type { ShippingEstimate } from "@/presentation/components/checkout/order-summary";
import { OrderSummary } from "@/presentation/components/checkout/order-summary";
import { PaymentRedirect } from "@/presentation/components/checkout/payment-redirect";
import { PromoCodeField } from "@/presentation/components/checkout/promo-code-field";
import { Icon } from "@/presentation/components/icon";
import { ICONS } from "@/presentation/components/icons";
import { Button } from "@/presentation/components/ui/button";
import { Container } from "@/presentation/components/ui/container";
import { FormField } from "@/presentation/components/ui/form-field";
import { TextLink } from "@/presentation/components/ui/text-link";
import { useCaptcha } from "@/presentation/hooks/use-captcha";
import {
  isPromoError,
  toCheckoutErrorMessage,
  toCheckoutFieldErrors,
} from "@/presentation/lib/checkout-errors";
import { useAuth } from "@/presentation/providers/auth-provider";
import { useCart } from "@/presentation/providers/cart-provider";
import { useUi } from "@/presentation/providers/ui-provider";

type Step = "details" | "review";

// Field yang divalidasi sebelum boleh lanjut dari step "details" ke "review".
const checkoutSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required").max(255, "Full name is too long"),
  phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .max(20, "Phone number is too long")
    .regex(new RegExp(CHECKOUT_PHONE_PATTERN), "Enter a valid phone number"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address")
    .max(255, "Email is too long"),
  address: z.string().trim().min(1, "Street address is required"),
  city: z.string().trim().min(1, "City is required").max(100, "City is too long"),
  province: z.string().trim().min(1, "Province is required").max(100, "Province is too long"),
  postalCode: z
    .string()
    .trim()
    .regex(/^[0-9]{5}$/, "Postal code must be 5 digits"),
  notes: z.string().max(500, "Delivery notes are too long").optional(),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

/** Alur checkout dua langkah, terhubung ke API — contract.md Bagian 38-39 (issue #43). */
export function CheckoutFlow() {
  const { items, subtotal, isHydrated, clearCart } = useCart();
  const { open: openOverlay } = useUi();
  const { user, isPending: isAuthPending } = useAuth();
  const [step, setStep] = useState<Step>("details");
  const captcha = useCaptcha("checkout");
  const [isPaying, setIsPaying] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  // Promo yang berhasil di-apply, dikunci ke isi cart dan email saat itu (lihat
  // `cartKey` dan `promoEmail` di bawah) — kalau salah satunya berubah
  // sesudahnya, hasil validasinya sudah tidak bisa dipercaya.
  const [appliedPromo, setAppliedPromo] = useState<{
    result: PromoValidationResultDto;
    cartKey: string;
    email: string;
  } | null>(null);
  // Estimasi ongkir — dikunci ke `shippingKey` (postal code + isi cart) di
  // bawah, sama seperti pola promo: kalau key berubah, nilai lama dianggap
  // basi dan dihitung ulang. Status "loading" sengaja TIDAK disimpan sebagai
  // state (lihat `shippingEstimate` di bawah) — kalau `shippingKey` belum
  // punya hasil maupun error, artinya sedang/perlu dihitung.
  const [shippingResult, setShippingResult] = useState<{ key: string; cost: number } | null>(null);
  const [shippingErrorKey, setShippingErrorKey] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    // Error validasi tidak memindahkan fokus, sama seperti perilaku tombol "Review Order" sebelumnya.
    shouldFocusError: false,
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      province: "",
      postalCode: "",
      notes: "",
    },
  });

  // Autofill dari akun — hanya field yang masih kosong, supaya isian yang sudah
  // diketik tamu sebelum login tidak tertimpa. Dijalankan ulang saat user
  // berganti (login di tengah checkout), tidak melakukan apa-apa saat logout.
  const accountId = user?.id;
  const accountName = user?.name;
  const accountPhone = user?.phone;
  const accountEmail = user?.email;
  useEffect(() => {
    if (!accountId) return;

    const fromAccount = [
      ["fullName", accountName],
      ["phone", accountPhone],
      ["email", accountEmail],
    ] as const;

    for (const [field, accountValue] of fromAccount) {
      const current = getValues(field) ?? "";
      const next = (accountValue ?? "").trim();
      if (!current.trim() && next) {
        setValue(field, next, { shouldValidate: true });
      }
    }
  }, [accountId, accountName, accountPhone, accountEmail, getValues, setValue]);

  // `useWatch` (bukan `form.watch()`) supaya kompatibel dengan React
  // Compiler — `watch()` mengembalikan fungsi yang tidak bisa di-memoize.
  const values = useWatch({ control });

  // Kunci isi cart saat promo di-apply. Kalau berubah (mis. qty diubah lewat
  // cart drawer), nominal promo sudah tidak valid — anggap belum di-apply dan
  // minta user apply ulang, bukan diam-diam memakai nominal lama.
  const cartKey = items.map((item) => `${item.variantSku}:${item.qty}`).join("|");
  // Email ikut dikunci karena sasaran newsletter subscribers bergantung padanya.
  // Promo yang diterima tanpa email tidak bergantung pada email, jadi mengisi
  // email sesudahnya tidak membatalkannya.
  const parsedEmail = checkoutSchema.shape.email.safeParse(values.email);
  const promoEmail = parsedEmail.success ? parsedEmail.data.toLowerCase() : "";
  const bagChanged = appliedPromo !== null && appliedPromo.cartKey !== cartKey;
  const emailChanged =
    appliedPromo !== null && appliedPromo.email !== "" && appliedPromo.email !== promoEmail;
  const activePromo = appliedPromo && !bagChanged && !emailChanged ? appliedPromo.result : null;
  const discountAmount = activePromo?.discountAmount ?? 0;

  // Sama seperti `cartKey`, tapi ikut mengunci postal code — ganti alamat
  // atau isi cart membuat estimasi ongkir lama tidak berlaku.
  const shippingKey = `${values.postalCode ?? ""}|${cartKey}`;

  // Hitung ongkir (contract.md Bagian 39, `POST /api/checkout/shipping-cost`)
  // begitu masuk step Review — postal code baru pasti valid di titik ini.
  // Dihitung ulang otomatis kalau `shippingKey` berubah (qty diubah lewat
  // cart drawer, atau balik ke Details lalu ganti kode pos).
  useEffect(() => {
    if (step !== "review") return;
    if (shippingResult?.key === shippingKey || shippingErrorKey === shippingKey) return;

    const controller = new AbortController();

    quoteShipping(
      containerClient.orders,
      {
        postalCode: values.postalCode ?? "",
        items: items.map((item) => ({ sku: item.variantSku, quantity: item.qty })),
      },
      controller.signal,
    )
      .then((quote) => setShippingResult({ key: shippingKey, cost: quote.shippingCost }))
      .catch(() => {
        if (!controller.signal.aborted) setShippingErrorKey(shippingKey);
      });

    return () => controller.abort();
  }, [step, shippingKey, shippingResult?.key, shippingErrorKey, items, values.postalCode]);

  const shippingEstimate: ShippingEstimate =
    shippingResult?.key === shippingKey
      ? { status: "ready", cost: shippingResult.cost }
      : shippingErrorKey === shippingKey
        ? { status: "error" }
        : { status: "loading" };

  // free_shipping meniadakan ongkir di total tampilan — nominal potongan
  // sesungguhnya (`discountAmount = shippingAmount`) baru dihitung backend
  // saat submit (contract.md Bagian 39 langkah 6).
  const effectiveShippingCost = activePromo?.freeShipping
    ? 0
    : shippingEstimate.status === "ready"
      ? shippingEstimate.cost
      : 0;
  const estimatedTotal = Math.max(subtotal - discountAmount + effectiveShippingCost, 0);

  // Skemanya hanya berisi field step "details". Dijalankan lewat `handleSubmit` (bukan `trigger`)
  // supaya form berstatus submitted: sejak itu `reValidateMode` (default "onChange") berlaku dan
  // error hilang begitu field diperbaiki.
  const handleContinueToReview = handleSubmit(() => setStep("review"));

  async function handlePlaceOrder(formValues: CheckoutFormValues) {
    setSubmitError(null);
    setIsPaying(true);
    try {
      const captchaToken = await captcha.getToken();
      // placeOrder juga menyimpan bookmark order di perangkat ini (token pelacakan guest hanya
      // terlihat sekali, di respons ini).
      const result = await placeOrder(
        containerClient,
        {
          name: formValues.fullName, // API memakai `name`, bukan `fullName`
          email: formValues.email,
          phone: formValues.phone,
          address: formValues.address,
          city: formValues.city,
          province: formValues.province,
          postalCode: formValues.postalCode,
          deliveryNotes: formValues.notes?.trim() || undefined, // API memakai `deliveryNotes`
          promoCode: activePromo?.code, // hanya promo yang masih valid untuk isi cart ini
          items: items.map((item) => ({ sku: item.variantSku, quantity: item.qty })),
        },
        new Date(),
        captchaToken,
      );
      // Urutan penting: set URL pembayaran dulu, baru kosongkan cart. Render
      // di bawah memeriksa `paymentUrl` SEBELUM cek cart kosong.
      setPaymentUrl(result.redirectUrl);
      clearCart();
    } catch (error) {
      // 422 yang menunjuk field form ditampilkan di field-nya, di langkah Details.
      const fieldErrors = toCheckoutFieldErrors(error);
      for (const { field, message } of fieldErrors) setError(field, { type: "server", message });
      if (fieldErrors.length > 0) setStep("details");
      else setSubmitError(toCheckoutErrorMessage(error, items));
      // Promo yang ditolak backend (mis. baru saja kedaluwarsa/limit habis)
      // tidak boleh terus dipakai di percobaan submit berikutnya.
      if (isPromoError(error)) setAppliedPromo(null);
      setIsPaying(false);
    }
  }

  // Setelah checkout sukses, pindah ke halaman pembayaran Midtrans. Dirender
  // paling atas, sebelum cek cart kosong — cart sudah dikosongkan di titik ini.
  if (paymentUrl) {
    return (
      <Container className="flex flex-col items-center gap-4 py-30 text-center">
        <p className="font-display text-h3">Redirecting to payment…</p>
        <PaymentRedirect url={paymentUrl} />
      </Container>
    );
  }

  if (isHydrated && items.length === 0) {
    return (
      <Container className="flex flex-col items-center gap-4 py-30 text-center">
        <p className="font-display text-h3">Your bag is empty</p>
        <p className="text-sm text-muted">Add a piece to your bag before checking out.</p>
        <TextLink href="/shop">EXPLORE THE SHOP</TextLink>
      </Container>
    );
  }

  return (
    // Enter di field memicu tombol submit pertama. Submit di langkah Details hanya boleh pindah ke
    // Review: order tidak boleh dibuat sebelum pembeli melihat ringkasannya.
    <Container
      as="form"
      onFocus={captcha.preload}
      onSubmit={step === "review" ? handleSubmit(handlePlaceOrder) : handleContinueToReview}
      noValidate
      className="py-10"
    >
      <nav className="flex items-center gap-2 text-xs uppercase tracking-label text-muted">
        <button type="button" onClick={() => openOverlay("cart")} className="hover:text-ink">
          Bag ({items.reduce((sum, item) => sum + item.qty, 0)})
        </button>
        <span aria-hidden="true">›</span>
        <button
          type="button"
          onClick={() => setStep("details")}
          disabled={step === "details"}
          className={step === "details" ? "text-ink" : "hover:text-ink"}
        >
          Details
        </button>
        <span aria-hidden="true">›</span>
        <span className={step === "review" ? "text-ink" : undefined}>Review</span>
      </nav>

      {/* Ajakan login untuk tamu — tidak memblokir checkout. Disembunyikan selama
          sesi masih dimuat supaya banner tidak berkedip untuk user yang login. */}
      {!isAuthPending && !user ? (
        <div className="mt-8 border border-hairline bg-warm p-6">
          <p className="text-sm">Have an account?</p>
          <p className="mt-1 text-xs text-muted">
            Sign in to fill in your details automatically — or continue as a guest.
          </p>
          <TextLink onClick={() => openOverlay("account")} className="mt-3 inline-block">
            Sign In or Create Account →
          </TextLink>
        </div>
      ) : null}

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Order Summary tampil duluan di mobile (di atas form) supaya
            pembeli langsung lihat isi pesanannya sebelum mengisi detail —
            `lg:order-2` mengembalikannya ke kolom kanan di desktop. */}
        <div className="min-w-0 order-1 lg:order-2">
          <div className="lg:sticky lg:top-28">
            <OrderSummary
              items={items}
              subtotal={subtotal}
              breakdown={
                step === "review"
                  ? {
                      promo: activePromo
                        ? {
                            code: activePromo.code,
                            discountAmount: activePromo.discountAmount,
                            freeShipping: activePromo.freeShipping,
                          }
                        : null,
                      shipping: shippingEstimate,
                      estimatedTotal,
                    }
                  : undefined
              }
            />
            <PromoCodeField
              items={items}
              email={promoEmail}
              applied={activePromo}
              onApply={(result) => setAppliedPromo({ result, cartKey, email: promoEmail })}
              onRemove={() => setAppliedPromo(null)}
            />
            {bagChanged || emailChanged ? (
              <p className="mt-2 text-xs text-danger">
                {bagChanged ? "Your bag changed" : "Your email changed"} — please apply the code
                again.
              </p>
            ) : null}
          </div>
        </div>

        <div className="order-2 min-w-0 lg:order-1 lg:max-w-175">
          {/* Kedua step tetap dirender di dalam `<form>` yang sama supaya
              nilainya (RHF) tidak hilang saat pindah step — cuma disembunyikan
              lewat `hidden`, bukan di-unmount. */}
          <div className={step === "details" ? "space-y-10" : "hidden"}>
            <section className="space-y-6">
              <h2 className="font-display text-h3">Contact</h2>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <FormField
                  label="Full Name"
                  {...register("fullName")}
                  error={errors.fullName?.message}
                />
                <FormField
                  label="Phone (WhatsApp)"
                  type="tel"
                  {...register("phone")}
                  error={errors.phone?.message}
                />
              </div>
              <FormField
                label="Email"
                type="email"
                {...register("email")}
                error={errors.email?.message}
              />
            </section>

            <section className="space-y-6">
              <h2 className="font-display text-h3">Delivery Address</h2>
              <FormField
                as="textarea"
                label="Street Address"
                rows={3}
                {...register("address")}
                error={errors.address?.message}
              />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                <FormField label="City" {...register("city")} error={errors.city?.message} />
                <FormField
                  label="Province"
                  {...register("province")}
                  error={errors.province?.message}
                />
                <FormField
                  label="Postal Code"
                  inputMode="numeric"
                  maxLength={5}
                  {...register("postalCode")}
                  error={errors.postalCode?.message}
                />
              </div>

              <FormField
                as="textarea"
                label="Delivery Notes"
                hint="Optional"
                rows={2}
                {...register("notes")}
                error={errors.notes?.message}
              />
            </section>

            <div>
              <Button variant="dark" size="lg" type={step === "details" ? "submit" : "button"}>
                Review Order →
              </Button>
            </div>
          </div>

          <div className={step === "review" ? "space-y-6" : "hidden"}>
            <h2 className="font-display text-h3">Review &amp; Pay</h2>

            <div className="space-y-1 text-sm text-muted">
              <p>{values.fullName}</p>
              <p>{values.phone}</p>
              <p>{values.email}</p>
              <p>
                {[values.address, values.city, values.province, values.postalCode]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {values.notes ? <p>{values.notes}</p> : null}
            </div>

            {submitError ? <p className="text-xs text-danger">{submitError}</p> : null}

            <div>
              <div ref={captcha.containerRef} />
              <Button
                type={step === "review" ? "submit" : "button"}
                variant="dark"
                size="lg"
                className="w-full"
                disabled={isPaying || shippingEstimate.status === "loading"}
              >
                {isPaying
                  ? "Processing…"
                  : shippingEstimate.status === "loading"
                    ? "Calculating shipping…"
                    : "Continue to Payment"}
              </Button>
            </div>

            <p className="flex items-center gap-2 text-xs text-muted">
              <Icon icon={ICONS.lock} className="size-3.5" />
              Payments are processed securely by Midtrans.
            </p>

            <button
              type="button"
              onClick={() => setStep("details")}
              className="text-xs uppercase tracking-label text-muted hover:text-ink"
            >
              ← Back to details
            </button>
          </div>
        </div>
      </div>
    </Container>
  );
}
