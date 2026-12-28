import { CAPTCHA_TOKEN_HEADER } from "@khena/shared";
import { Elysia } from "elysia";
import type { Container } from "../../../../container";
import { RateLimitedError } from "../../../../domain/shared/errors";
import { userSessionPlugin } from "../../plugins/user-session.plugin";
import { clientIp, FixedWindowRateLimiter } from "../../rate-limiter";
import { contextOf, setRequestActor } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorEnvelope, errorResponses } from "../../schemas/common";
import {
  checkoutBody,
  checkoutResultSchema,
  shippingQuoteBody,
  shippingQuoteSchema,
} from "./order.schemas";

const PER_MINUTE = 60_000;

/** Checkout publik (guest boleh). Dilindungi SameSite=lax + CORS + parse json + rate limit per IP. */
export const checkoutController = (c: Container) => {
  const quoteLimiter = new FixedWindowRateLimiter({ limit: 30, windowMs: PER_MINUTE });
  const checkoutLimiter = new FixedWindowRateLimiter({ limit: 10, windowMs: PER_MINUTE });
  const limited = { 429: errorEnvelope };

  return new Elysia({ name: "checkout-controller", prefix: "/checkout" })
    .use(userSessionPlugin(c))
    .post(
      "/shipping-cost",
      async ({ body, request, server }) => {
        if (!quoteLimiter.consume(clientIp(request, server, c.config.trustProxy)))
          throw new RateLimitedError();
        const data = await runAction(
          c.logger,
          c.useCases.order.calculateShipping,
          body,
          contextOf(request),
        );
        return { data };
      },
      {
        parse: "json",
        body: shippingQuoteBody,
        response: { 200: dataEnvelope(shippingQuoteSchema), ...errorResponses, ...limited },
      },
    )
    .post(
      "/",
      async ({ body, request, server, user, status }) => {
        if (!checkoutLimiter.consume(clientIp(request, server, c.config.trustProxy)))
          throw new RateLimitedError();
        await c.captcha.verify(request.headers.get(CAPTCHA_TOKEN_HEADER));
        // Actor ditetapkan SEBELUM runAction: user login → user:<id> (sudah diset guard), selain itu guest:<email>.
        if (!user)
          setRequestActor(request, { kind: "guest", email: body.email.trim().toLowerCase() });
        const data = await runAction(
          c.logger,
          c.useCases.order.checkout,
          { ...body, userId: user?.userId ?? null },
          contextOf(request),
          { entityId: (result) => result.orderId },
        );
        return status(201, { data });
      },
      {
        optionalUser: true,
        parse: "json",
        body: checkoutBody,
        response: {
          201: dataEnvelope(checkoutResultSchema),
          ...errorResponses,
          ...limited,
          502: errorEnvelope,
          503: errorEnvelope,
        },
      },
    );
};
