import type { TrackOrderDto } from "@khena/shared";
import type { OrderRepository } from "../../domain/order/order.repository";
import { NotFoundError } from "../../domain/shared/errors";
import type { Clock } from "../ports/clock.port";
import type { SecureTokens } from "../ports/secure-token.port";
import type { UseCase } from "../shared/use-case";
import { toTrackOrderDto } from "./order.mappers";

/** Pelacakan order guest lewat token. Invoice tidak ada ATAU token salah → pesan sama (invoice tidak bisa ditebak). */
export class TrackOrderUseCase
  implements UseCase<{ invoiceNumber: string; token: string }, TrackOrderDto>
{
  readonly name = "order.public.track";

  constructor(
    private readonly deps: { orders: OrderRepository; tokens: SecureTokens; clock: Clock },
  ) {}

  async execute(input: { invoiceNumber: string; token: string }): Promise<TrackOrderDto> {
    const order = await this.deps.orders.findByInvoice(input.invoiceNumber);
    if (
      !order ||
      !order.trackingTokenHash ||
      !this.deps.tokens.equals(this.deps.tokens.hash(input.token), order.trackingTokenHash)
    ) {
      throw new NotFoundError("order not found");
    }
    return toTrackOrderDto(order, this.deps.clock.now());
  }
}
