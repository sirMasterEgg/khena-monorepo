import { z } from "zod";

export const PAYMENT_METHODS = ["cash", "transfer", "debit", "credit", "qris"] as const;

const itemSchema = z.object({
  variantId: z.string().min(1, "Product is required"),
  // 4 field di bawah HANYA snapshot untuk tampilan & hitung subtotal;
  // TIDAK ikut dikirim ke API. Disimpan di baris agar nama/harga tidak
  // hilang saat daftar hasil pencarian berganti.
  variantName: z.string(),
  sku: z.string(),
  price: z.number(),
  stock: z.number(),
  quantity: z.number().int().min(1, "At least 1"),
});

export const orderSalesSchema = z
  .object({
    customerId: z.string().min(1, "Customer is required"),
    orderDate: z.string().min(1, "Order date is required"),
    paymentMethod: z.enum(PAYMENT_METHODS),
    shippingAddress: z.string().min(1, "Address is required"),
    shippingCity: z.string().min(1, "City is required").max(100),
    shippingProvince: z.string().min(1, "Province is required").max(100),
    shippingZipCode: z.string().min(1, "Postal code is required").max(20),
    internalNote: z.string(),
    items: z.array(itemSchema).min(1, "At least 1 item"),
  })
  .superRefine((v, ctx) => {
    // API balas 400 "duplicate product in items" — cegah di client.
    const seen = new Set<string>();
    v.items.forEach((item, i) => {
      if (item.variantId && seen.has(item.variantId)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "variantId"],
          message: "This product is already added in another row",
        });
      }
      seen.add(item.variantId);

      // API balas 400 "insufficient stock for <SKU>" — cegah lebih awal.
      if (item.variantId && item.quantity > item.stock) {
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "quantity"],
          message: `Stock left ${item.stock}`,
        });
      }
    });
  });

export type OrderSalesFormData = z.infer<typeof orderSalesSchema>;
