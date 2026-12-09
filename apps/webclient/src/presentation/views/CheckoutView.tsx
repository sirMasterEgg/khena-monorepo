"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { placeOrder, quoteShipping } from "@/application/order/order.use-cases";
import { isAppError } from "@/application/shared/app-error";
import { containerClient } from "@/container.client";
import { subtotal, toCheckoutItems } from "@/domain/cart/cart";
import { FormField } from "../components/FormField";
import { useCart } from "../hooks/useCart";
import { errorMessage } from "../lib/error-message";
import { formatRupiah } from "../lib/format";
import { emailSchema, nameSchema, phoneSchema } from "../lib/schemas";

const schema = z.object({
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  address: z.string().trim().min(5, "Alamat minimal 5 karakter").max(500),
  city: z.string().trim().min(2, "Kota wajib diisi").max(100),
  province: z.string().trim().min(2, "Provinsi wajib diisi").max(100),
  postalCode: z.string().regex(/^[0-9]{5}$/, "Kode pos harus 5 digit"),
  deliveryNotes: z.string().max(500),
});
type Values = z.infer<typeof schema>;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export function CheckoutView() {
  const router = useRouter();
  const { cart, ready, clear } = useCart();
  const { user } = containerClient.auth.useSession();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isValid },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      province: "",
      postalCode: "",
      deliveryNotes: "",
    },
  });

  // Keranjang kosong → kembali ke /keranjang.
  useEffect(() => {
    if (ready && cart.lines.length === 0) router.replace("/keranjang");
  }, [ready, cart.lines.length, router]);

  // User login: prefill data pembeli (hanya field yang masih kosong, masih boleh diubah).
  useEffect(() => {
    if (!user) return;
    const current = getValues();
    if (!current.name) setValue("name", user.name, { shouldValidate: true });
    if (!current.email) setValue("email", user.email, { shouldValidate: true });
    if (!current.phone) setValue("phone", user.phone, { shouldValidate: true });
  }, [user, getValues, setValue]);

  const postalCode = useDebounced(watch("postalCode"), 500);
  const items = toCheckoutItems(cart);
  const quote = useQuery({
    queryKey: ["shipping-quote", postalCode, items],
    queryFn: () => quoteShipping(containerClient.orders, { postalCode, items }),
    enabled: /^[0-9]{5}$/.test(postalCode) && items.length > 0,
    retry: false,
  });

  const checkout = useMutation({
    mutationFn: (values: Values) =>
      placeOrder(
        containerClient,
        { ...values, deliveryNotes: values.deliveryNotes || undefined, items },
        new Date(),
      ),
    meta: { action: "order.checkout.create" },
  });

  async function onSubmit(values: Values) {
    setFormError(null);
    try {
      const result = await checkout.mutateAsync(values);
      clear();
      // Halaman bayar Midtrans Snap (dengan provider fake langsung ke /checkout/selesai).
      window.location.assign(result.redirectUrl);
    } catch (error) {
      // Keranjang TIDAK dikosongkan supaya pembeli bisa memperbaikinya.
      setFormError(errorMessage(error));
    }
  }

  if (!ready) return <p className="py-10 text-center text-stone-500">Memuat…</p>;

  const shipping = quote.data?.shippingCost;
  const quoteError = quote.error && isAppError(quote.error) ? errorMessage(quote.error) : null;
  const canPay = isValid && shipping !== undefined && !checkout.isPending;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="grid gap-8 md:grid-cols-[1fr_340px]"
    >
      <div className="space-y-4">
        {formError && (
          <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
            {formError}{" "}
            <Link href="/keranjang" className="underline">
              Kembali ke keranjang
            </Link>
          </div>
        )}
        <h2 className="font-semibold">Data pembeli</h2>
        <FormField
          label="Nama"
          autoComplete="name"
          error={errors.name?.message}
          {...register("name")}
        />
        <div className="grid gap-4 md:grid-cols-2">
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
        </div>
        <h2 className="pt-2 font-semibold">Alamat pengiriman</h2>
        <FormField
          label="Alamat"
          autoComplete="street-address"
          error={errors.address?.message}
          {...register("address")}
        />
        <div className="grid gap-4 md:grid-cols-3">
          <FormField label="Kota" error={errors.city?.message} {...register("city")} />
          <FormField label="Provinsi" error={errors.province?.message} {...register("province")} />
          <FormField
            label="Kode pos"
            inputMode="numeric"
            error={errors.postalCode?.message}
            {...register("postalCode")}
          />
        </div>
        <FormField
          label="Catatan pengiriman (opsional)"
          error={errors.deliveryNotes?.message}
          {...register("deliveryNotes")}
        />
      </div>
      <aside className="h-fit space-y-2 rounded-lg border border-stone-200 p-4">
        <h2 className="font-semibold">Ringkasan</h2>
        <ul className="text-sm">
          {cart.lines.map((line) => (
            <li key={line.sku} className="flex justify-between gap-2">
              <span>
                {line.productName}
                {line.variantLabel ? ` (${line.variantLabel})` : ""} × {line.quantity}
              </span>
              <span>{formatRupiah(line.unitPrice * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t pt-2">
          <span>Subtotal</span>
          <span>{formatRupiah(subtotal(cart))}</span>
        </p>
        <p className="flex justify-between" data-testid="shipping-line">
          <span>Ongkir</span>
          <span>
            {quote.isFetching
              ? "Menghitung…"
              : shipping !== undefined
                ? formatRupiah(shipping)
                : "-"}
          </span>
        </p>
        {quoteError && (
          <p className="text-sm text-red-600" role="alert">
            {quoteError}
          </p>
        )}
        <p className="flex justify-between border-t pt-2 font-semibold">
          <span>Total</span>
          <span>{formatRupiah(subtotal(cart) + (shipping ?? 0))}</span>
        </p>
        <button
          type="submit"
          disabled={!canPay}
          className="mt-3 w-full rounded bg-stone-900 px-4 py-3 font-medium text-white disabled:cursor-not-allowed disabled:bg-stone-300"
        >
          {checkout.isPending ? "Memproses…" : "Bayar sekarang"}
        </button>
      </aside>
    </form>
  );
}
