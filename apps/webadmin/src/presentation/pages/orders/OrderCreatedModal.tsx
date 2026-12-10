import type { AdminOrderDetailDto, PaymentMethod } from "@khena/shared";
import { Button, Divider, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPrinter } from "@tabler/icons-react";
import dayjs from "dayjs";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { formatCurrency, itemDisplayName } from "./format";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  transfer: "Transfer",
  debit: "Debit card",
  credit: "Credit card",
  qris: "QRIS",
};

function OrderCreatedBody({
  order,
  customerName,
}: {
  order: AdminOrderDetailDto;
  customerName: string;
}) {
  return (
    <Stack gap="md">
      {/* Header */}
      <Stack gap={2} align="center">
        <Text fw={700} size="lg">
          Khena Furniture
        </Text>
        <Text size="xs" c="dimmed">
          {order.invoiceNumber}
        </Text>
        <Text size="xs" c="dimmed">
          {dayjs(order.orderDate).format("DD MMM YYYY")}
        </Text>
        <Text size="sm" mt={4}>
          Customer: {customerName}
        </Text>
        <StatusBadge status="pending" />
      </Stack>

      <Divider variant="dashed" />

      {/* Alamat kirim */}
      <Stack gap={2}>
        <Text fw={700} size="sm">
          Shipping address
        </Text>
        <Text size="sm">{order.shipping.address}</Text>
        <Text size="sm">
          {order.shipping.city}, {order.shipping.province} {order.shipping.postalCode}
        </Text>
      </Stack>

      <Divider variant="dashed" />

      {/* Daftar item */}
      <Stack gap="xs">
        {order.items.map((item) => (
          <Group key={item.id} justify="space-between" wrap="nowrap">
            <Stack gap={0} style={{ minWidth: 0 }}>
              <Text size="sm" lineClamp={1}>
                {itemDisplayName(item)}
              </Text>
              <Text size="xs" c="dimmed">
                {item.quantity} × {formatCurrency(item.unitPrice)}
              </Text>
            </Stack>
            <Text size="sm" fw={500}>
              {formatCurrency(item.lineTotal)}
            </Text>
          </Group>
        ))}
      </Stack>

      <Divider variant="dashed" />

      {/* Ringkasan */}
      <Stack gap="xs">
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            Subtotal
          </Text>
          <Text size="sm">{formatCurrency(order.subtotal)}</Text>
        </Group>
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            Shipping
          </Text>
          <Text size="sm">{formatCurrency(order.shippingAmount)}</Text>
        </Group>
        <Group justify="space-between">
          <Text fw={700}>Total</Text>
          <Text fw={700} fz="xl">
            {formatCurrency(order.total)}
          </Text>
        </Group>
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            Payment method
          </Text>
          <Text size="sm">{order.paymentMethod ? METHOD_LABELS[order.paymentMethod] : "—"}</Text>
        </Group>
      </Stack>

      {order.note && (
        <>
          <Divider variant="dashed" />
          <Stack gap={2}>
            <Text fw={700} size="sm">
              Internal note
            </Text>
            <Text size="sm">{order.note}</Text>
          </Stack>
        </>
      )}
    </Stack>
  );
}

/** Buka modal ringkasan setelah order sales berhasil dibuat. */
export function openOrderCreatedModal(order: AdminOrderDetailDto, customerName: string) {
  const id = modals.open({
    title: "Order created",
    centered: true,
    children: (
      <Stack gap="lg">
        <OrderCreatedBody order={order} customerName={customerName} />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={() => modals.close(id)}>
            Close
          </Button>
          <Button leftSection={<IconPrinter size={16} />} onClick={() => window.print()}>
            Print
          </Button>
        </Group>
      </Stack>
    ),
  });
}
