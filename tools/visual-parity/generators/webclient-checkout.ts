/** Fixture checkout webclient: ongkir, validasi promo, dan kegagalannya. */
import { type Fixture, ok } from "./lib";

/** Subtotal keranjang yang di-seed spec: 2 x 4.050.000 + 1 x 750.000. */
const SUBTOTAL = 8_850_000;

export function checkoutShippingFixtures(): Fixture {
  return { "POST /api/checkout/shipping-cost": ok({ data: { shippingCost: 125000 } }) };
}

export function checkoutShippingFailsFixtures(): Fixture {
  return {
    "POST /api/checkout/shipping-cost": {
      status: 502,
      body: {
        error: {
          code: "SHIPPING_ERROR",
          message: "failed to calculate shipping cost",
          details: null,
        },
      },
    },
  };
}

/** Promo persentase 10%: potongan 885.000. */
export function checkoutPromoOkFixtures(): Fixture {
  return {
    ...checkoutShippingFixtures(),
    "POST /api/promo/validate": ok({
      data: {
        code: "HEMAT10",
        discountType: "percentage",
        discountValue: 10,
        subtotal: SUBTOTAL,
        eligibleSubtotal: SUBTOTAL,
        discountAmount: SUBTOTAL / 10,
        freeShipping: false,
      },
    }),
  };
}

export function checkoutPromoInvalidFixtures(): Fixture {
  return {
    ...checkoutShippingFixtures(),
    "POST /api/promo/validate": {
      status: 400,
      body: { error: { code: "BAD_REQUEST", message: "promo code not found", details: null } },
    },
  };
}
