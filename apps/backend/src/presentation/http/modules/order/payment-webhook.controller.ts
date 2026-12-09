import { Elysia, t } from "elysia";
import type { Container } from "../../../../container";
import { contextOf, setRequestActor } from "../../request-state";
import { runAction } from "../../run-action";
import { dataEnvelope, errorResponses } from "../../schemas/common";

/**
 * Webhook Midtrans (server-to-server, tanpa CORS khusus). Dilindungi signature, bukan sesi.
 * Body longgar karena Midtrans mengirim banyak field. Selalu 200 kalau signature valid,
 * termasuk status yang diabaikan.
 */
export const paymentWebhookController = (c: Container) =>
  new Elysia({ name: "payment-webhook-controller", prefix: "/payments/midtrans" }).post(
    "/notification",
    async ({ body, request }) => {
      setRequestActor(request, { kind: "webhook", provider: "midtrans" });
      const data = await runAction(
        c.logger,
        c.useCases.order.handlePaymentNotification,
        body,
        contextOf(request),
      );
      return { data };
    },
    {
      parse: "json",
      body: t.Object(
        {
          order_id: t.String({ maxLength: 100 }),
          status_code: t.String({ maxLength: 10 }),
          gross_amount: t.String({ maxLength: 30 }),
          signature_key: t.String({ maxLength: 200 }),
          transaction_status: t.String({ maxLength: 50 }),
          fraud_status: t.Optional(t.String({ maxLength: 50 })),
          payment_type: t.Optional(t.String({ maxLength: 50 })),
        },
        { additionalProperties: true },
      ),
      response: { 200: dataEnvelope(t.Object({ handled: t.Boolean() })), ...errorResponses },
    },
  );
