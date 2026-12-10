import type { AdminOrderDetailDto, OrderStatus } from "@khena/shared";
import {
  Button,
  Card,
  Group,
  Loader,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Timeline,
  Title,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useState } from "react";
import { useParams } from "react-router";
import { allowedNextStatuses } from "../../../domain/order/order-status";
import { StatusBadge, statusLabel } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import { useOrder, useUpdateOrderStatus } from "../../hooks/orders";
import { formatActor, formatDateTime, formatRupiah } from "../../lib/format";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm">{value ?? "-"}</Text>
    </div>
  );
}

function StatusPanel({ order }: { order: AdminOrderDetailDto }) {
  const update = useUpdateOrderStatus();
  const options = allowedNextStatuses(order);
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [adminNote, setAdminNote] = useState("");
  if (options.length === 0) return <Text c="dimmed">Status order sudah final.</Text>;

  async function submit() {
    if (!target) return;
    try {
      await update.mutateAsync({
        id: order.id,
        input: { status: target, trackingNumber, adminNote },
      });
      notifySuccess("Status order diperbarui");
      setTarget(null);
      setTrackingNumber("");
      setAdminNote("");
    } catch (error) {
      notifyError(error);
    }
  }

  function onClick() {
    if (target === "cancelled") {
      modals.openConfirmModal({
        title: "Batalkan order",
        children: (
          <Text size="sm">
            Stok akan dikembalikan. Kalau order sudah dibayar, refund dilakukan manual di luar
            sistem.
          </Text>
        ),
        labels: { confirm: "Batalkan order", cancel: "Kembali" },
        confirmProps: { color: "red" },
        onConfirm: submit,
      });
    } else {
      void submit();
    }
  }

  return (
    <Stack>
      <Select
        label="Ubah status ke"
        placeholder="Pilih status"
        data={options.map((value) => ({ value, label: statusLabel(value) }))}
        value={target}
        onChange={(v) => setTarget(v as OrderStatus | null)}
      />
      {target === "shipped" && (
        <TextInput
          label="Nomor resi"
          required
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.currentTarget.value)}
        />
      )}
      <Textarea
        label="Catatan admin (opsional)"
        value={adminNote}
        onChange={(e) => setAdminNote(e.currentTarget.value)}
      />
      <Group>
        <Button disabled={!target} loading={update.isPending} onClick={onClick}>
          Simpan status
        </Button>
      </Group>
    </Stack>
  );
}

export function OrderDetailPage() {
  const { id = "" } = useParams();
  const me = useSession((state) => state.me);
  const { data: order, isLoading, error } = useOrder(id);
  if (isLoading) return <Loader />;
  if (error || !order) return <Text c="red">Order tidak ditemukan.</Text>;

  return (
    <>
      <PageHeader
        title={order.invoiceNumber}
        actions={
          <>
            <StatusBadge value={order.status} />
            <StatusBadge value={order.paymentStatus} />
          </>
        }
      />
      <SimpleGrid cols={{ base: 1, md: 2 }} mb="md">
        <Card withBorder>
          <Title order={5} mb="sm">
            Pembeli & pengiriman
          </Title>
          <SimpleGrid cols={2}>
            <Field label="Nama" value={order.buyer.name} />
            <Field label="Email" value={order.buyer.email} />
            <Field label="Telepon" value={order.buyer.phone} />
            <Field label="Akun" value={order.buyer.userId ? "Terdaftar" : "Tamu"} />
            <Field
              label="Alamat"
              value={`${order.shipping.address}, ${order.shipping.city}, ${order.shipping.province} ${order.shipping.postalCode}`}
            />
            <Field label="Catatan kirim" value={order.shipping.notes} />
            <Field
              label="Kurir"
              value={
                order.courierCode ? `${order.courierCode} ${order.courierService ?? ""}` : null
              }
            />
            <Field label="Nomor resi" value={order.trackingNumber} />
          </SimpleGrid>
        </Card>
        <Card withBorder>
          <Title order={5} mb="sm">
            Pembayaran
          </Title>
          <SimpleGrid cols={2}>
            <Field label="Tipe" value={order.paymentType} />
            <Field label="Dibayar pada" value={formatDateTime(order.paidAt)} />
            <Field label="Kedaluwarsa" value={formatDateTime(order.paymentExpiresAt)} />
            <Field label="Alasan batal" value={order.cancelReason} />
            <Field label="Catatan admin" value={order.adminNote} />
            <Field
              label="Diubah"
              value={`${formatDateTime(order.updatedAt)} oleh ${formatActor(order.updatedBy, me?.id)}`}
            />
          </SimpleGrid>
        </Card>
      </SimpleGrid>
      <Card withBorder mb="md">
        <Title order={5} mb="sm">
          Item
        </Title>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>SKU</Table.Th>
              <Table.Th>Produk</Table.Th>
              <Table.Th>Warna</Table.Th>
              <Table.Th>Harga</Table.Th>
              <Table.Th>Qty</Table.Th>
              <Table.Th>Subtotal</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {order.items.map((item) => (
              <Table.Tr key={item.id}>
                <Table.Td>{item.sku}</Table.Td>
                <Table.Td>{item.productName}</Table.Td>
                <Table.Td>{item.colorName ?? "-"}</Table.Td>
                <Table.Td>{formatRupiah(item.unitPrice)}</Table.Td>
                <Table.Td>{item.quantity}</Table.Td>
                <Table.Td>{formatRupiah(item.lineTotal)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Stack gap={2} mt="sm" align="flex-end">
          <Text size="sm">Subtotal: {formatRupiah(order.subtotal)}</Text>
          <Text size="sm">Ongkir: {formatRupiah(order.shippingAmount)}</Text>
          <Text fw={700}>Total: {formatRupiah(order.total)}</Text>
        </Stack>
      </Card>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <IfCan code="order.update">
          <Card withBorder>
            <Title order={5} mb="sm">
              Ubah status
            </Title>
            <StatusPanel order={order} />
          </Card>
        </IfCan>
        <Card withBorder>
          <Title order={5} mb="sm">
            Riwayat
          </Title>
          <Timeline active={3} bulletSize={14}>
            <Timeline.Item title="Order dibuat">
              {formatDateTime(order.orderDate)} oleh {formatActor(order.createdBy, me?.id)}
            </Timeline.Item>
            {order.paidAt && (
              <Timeline.Item title="Dibayar">{formatDateTime(order.paidAt)}</Timeline.Item>
            )}
            {order.cancelledAt && (
              <Timeline.Item title="Dibatalkan">
                {formatDateTime(order.cancelledAt)}
                {order.cancelReason ? ` — ${order.cancelReason}` : ""}
              </Timeline.Item>
            )}
          </Timeline>
        </Card>
      </SimpleGrid>
    </>
  );
}
