import { DISCOUNT_TYPES } from "@khena/shared";
import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { RateLimitedError } from "../../../../domain/shared/errors";
import { userSessionPlugin } from "../../plugins/user-session.plugin";
import { clientIp, FixedWindowRateLimiter } from "../../rate-limiter";
import { contextOf } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorEnvelope, errorResponses, literalUnion } from "../../schemas/common";

const resultSchema = t.Object({
  code: t.String(),
  discountType: literalUnion(DISCOUNT_TYPES),
  discountValue: t.Number(),
  subtotal: t.Number(),
  eligibleSubtotal: t.Number(),
  discountAmount: t.Number(),
  freeShipping: t.Boolean(),
});

/** Validasi kode promo (publik, guest boleh). Rate limit per IP seperti ongkir. */
export const promoController = (c: Container) => {
  const limiter = new FixedWindowRateLimiter({ limit: 30, windowMs: 60_000 });
  return new Elysia({ name: "promo-controller", prefix: "/promo" }).use(userSessionPlugin(c)).post(
    "/validate",
    async ({ body, request, server, user }) => {
      if (!limiter.consume(clientIp(request, server, c.config.trustProxy))) {
        throw new RateLimitedError();
      }
      const data = await runAction(
        c.logger,
        c.useCases.promo.validate,
        { ...body, userId: user?.userId ?? null },
        contextOf(request),
      );
      return { data };
    },
    {
      optionalUser: true,
      parse: "json",
      body: t.Object({
        code: t.String({ minLength: 1, maxLength: 50 }),
        items: t.Array(
          t.Object({
            sku: t.String({ minLength: 1, maxLength: 64 }),
            quantity: t.Integer({ minimum: 1, maximum: 99 }),
          }),
          { minItems: 1, maxItems: 20 },
        ),
        email: t.Optional(t.String({ format: "email", maxLength: 320 })),
      }),
      response: { 200: dataEnvelope(resultSchema), ...errorResponses, 429: errorEnvelope },
    },
  );
};
