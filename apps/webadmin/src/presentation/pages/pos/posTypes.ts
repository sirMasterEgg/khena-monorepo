import type { PosOrderDto, VariantSearchItemDto } from "@khena/shared";

/** Satu baris keranjang. `qty` selalu >= 1. */
export type CartItem = {
  variant: VariantSearchItemDto;
  qty: number;
};

/** Metode pembayaran versi UI. "card" dipetakan ke debit di use case (lihat POS_METHOD_MAP). */
export type { PosUiPaymentMethod as PaymentMethod } from "@/application/order-channel/order-channel.use-cases";

/**
 * Data struk. `order` adalah respons server apa adanya; `customerName`
 * disimpan terpisah supaya struk tidak bergantung pada bentuk `customer` di DTO.
 */
export type CompletedSale = {
  order: PosOrderDto;
  /** null untuk transaksi walk-in. */
  customerName: string | null;
};
