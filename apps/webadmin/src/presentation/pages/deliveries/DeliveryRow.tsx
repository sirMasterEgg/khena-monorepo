import type { DeliveryTimeSlot, OrderStatus } from "@khena/shared";
import { Group, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconTruck } from "@tabler/icons-react";
import { useNavigate } from "react-router";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { pluralize } from "@/presentation/lib/format";

const TIME_SLOT_LABEL: Record<string, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

interface DeliveryRowProps {
  /** sales_orders.id (uuid) — tujuan navigasi. BUKAN nomor invoice. */
  orderId: string;
  invoiceNumber: string;
  customerName: string | null;
  city: string | null;
  status: OrderStatus;
  timeSlot?: DeliveryTimeSlot | string | null;
  /** Hanya diisi di kartu Overdue. */
  daysOverdue?: number;
  /** Kolom hari di tampilan mingguan: sempit, jadi ditumpuk tanpa ikon dan teks dibungkus. */
  compact?: boolean;
}

/** Satu baris pengiriman — dipakai di kartu Overdue maupun grid mingguan. */
export function DeliveryRow({
  orderId,
  invoiceNumber,
  customerName,
  city,
  status,
  timeSlot,
  daysOverdue,
  compact,
}: DeliveryRowProps) {
  const navigate = useNavigate();

  if (compact) {
    return (
      <Stack
        gap={4}
        align="flex-start"
        style={{ cursor: "pointer", overflowWrap: "anywhere" }}
        onClick={() => navigate(`/orders/${orderId}`)}
      >
        <Text fw={600}>{customerName ?? "—"}</Text>
        <Text size="sm" c="dimmed">
          #{invoiceNumber}
        </Text>
        <Text size="sm" c="dimmed">
          {city ?? "—"}
        </Text>
        {timeSlot && <Text size="xs">{TIME_SLOT_LABEL[timeSlot] ?? timeSlot}</Text>}
        <StatusBadge status={status} variant="light" />
      </Stack>
    );
  }

  return (
    <Group
      gap="sm"
      wrap="nowrap"
      style={{ cursor: "pointer" }}
      onClick={() => navigate(`/orders/${orderId}`)}
    >
      <ThemeIcon size="lg" variant="light" color="gray">
        <IconTruck size={18} />
      </ThemeIcon>

      <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
        <Text fw={600} truncate>
          {customerName ?? "—"}
        </Text>
        <Text size="sm" c="dimmed" truncate>
          #{invoiceNumber} · {city ?? "—"}
        </Text>
        {timeSlot && (
          <Text size="xs" c="dimmed">
            {TIME_SLOT_LABEL[timeSlot] ?? timeSlot}
          </Text>
        )}
        {daysOverdue != null && (
          <Text size="xs" c="red">
            {pluralize(daysOverdue, "day", "days")} late
          </Text>
        )}
      </Stack>

      <StatusBadge status={status} variant="light" />
    </Group>
  );
}
