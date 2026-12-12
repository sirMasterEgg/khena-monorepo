import type { OrderStatus, PaymentStatus } from "@khena/shared";
import { Group, Menu } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { allowedNextStatuses } from "@/domain/order/order-status";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { usePermissions } from "@/presentation/hooks/usePermissions";

interface StatusMenuProps {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  onChange: (status: OrderStatus) => void;
}

/** Badge status yang bisa diklik → dropdown untuk mengganti status order. */
export function StatusMenu({ status, paymentStatus, onChange }: StatusMenuProps) {
  const { can } = usePermissions();
  const options = allowedNextStatuses({ status, paymentStatus });

  // Status terminal (completed/cancelled) tidak punya transisi keluar, dan tanpa order.update
  // status tidak boleh diganti — tampilkan badge polos tanpa dropdown.
  if (options.length === 0 || !can("order.update")) {
    return <StatusBadge status={status} />;
  }

  return (
    <Menu shadow="md" position="bottom-start" withinPortal>
      <Menu.Target>
        {/* stopPropagation supaya klik badge tidak membuka detail baris. */}
        <Group
          gap={4}
          wrap="nowrap"
          style={{ cursor: "pointer", display: "inline-flex" }}
          onClick={(e) => e.stopPropagation()}
        >
          <StatusBadge status={status} />
          <IconChevronDown size={14} color="var(--mantine-color-dimmed)" />
        </Group>
      </Menu.Target>
      <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
        <Menu.Label>Change status</Menu.Label>
        {options.map((option) => (
          <Menu.Item key={option} onClick={() => onChange(option)}>
            <StatusBadge status={option} variant="light" />
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
