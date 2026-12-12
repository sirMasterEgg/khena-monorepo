import type { DeliveryTimeSlot, OrderStatus, UpdateOrderDetailsRequest } from "@khena/shared";
import {
  Alert,
  Anchor,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Container,
  Divider,
  Grid,
  Group,
  Loader,
  Select,
  Stack,
  Stepper,
  Switch,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconCircleCheck,
  IconClock,
  IconPrinter,
  IconReceipt,
  IconSettings,
  IconTruck,
} from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import {
  useMarkOrderPacked,
  useOrder,
  useUpdateOrderDetails,
  useUpdateOrderStatus,
} from "@/presentation/hooks/orders";
import { useOnKeyChange } from "@/presentation/hooks/useOnKeyChange";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { CustomerAvatar } from "@/presentation/pages/customers/CustomerAvatar";
import { formatCurrency, formatDate, itemDisplayName } from "./format";
import { PackChecklist } from "./PackChecklist";
import { PrintDocumentModal } from "./PrintDocumentModal";
import { ShipOrderModal } from "./ShipOrderModal";

const TIME_SLOT_OPTIONS = [
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
];

const TIME_SLOT_LABEL: Record<DeliveryTimeSlot, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

/**
 * Tombol aksi di akhir wizard, menyesuaikan status order saat ini. `pending`
 * sengaja TIDAK ada di sini — transisi pending → processing sekarang hanya
 * bisa dipicu dari langkah Pack (lihat tombol "Start processing" di sana),
 * supaya packing selalu terkunci sampai order mulai diproses.
 */
const NEXT_STATUS_ACTION: Partial<
  Record<OrderStatus, { label: string; icon: typeof IconTruck; next: OrderStatus }>
> = {
  processing: { label: "Confirm & ship", icon: IconTruck, next: "shipped" },
  shipped: {
    label: "Mark as complete",
    icon: IconCircleCheck,
    next: "completed",
  },
};

/** Satu baris field: label tebal di atas nilainya. */
function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <Stack gap={2}>
      <Text size="sm" fw={700}>
        {label}
      </Text>
      <Text size="sm" c="dimmed">
        {value || "—"}
      </Text>
    </Stack>
  );
}

export function OrderDetail() {
  const navigate = useNavigate();
  const { id } = useParams();

  const { data: order, isLoading, isError, error } = useOrder(id ?? "");

  usePageTitle(order ? `Order #${order.invoiceNumber}` : "Order");

  // Langkah wizard aktif — dihitung ulang dari status setiap kali statusnya
  // berubah (bukan tiap render, supaya tidak mengganggu navigasi manual user).
  const [active, setActive] = useState(0);
  // Kuncinya hanya status, supaya langkah wizard tidak ter-reset tiap kali order di-refetch
  // (mis. setelah packing) tanpa status-nya berubah.
  useOnKeyChange(order?.status ?? null, () => {
    if (!order) return;
    const isEditable = order.status === "pending" || order.status === "processing";
    const packedAll = order.items.every((i) => i.isPacked ?? false);
    if (isEditable) {
      setActive(packedAll ? 1 : 0);
    } else {
      setActive(order.status === "completed" ? 3 : 2);
    }
  });

  // Form jadwal delivery — di-seed ulang dari data server (bukan state independen).
  const [deliveryDate, setDeliveryDate] = useState<string | null>(null);
  const [timeSlot, setTimeSlot] = useState<DeliveryTimeSlot | null>(null);
  const [deliveryNotes, setDeliveryNotes] = useState("");
  // Delivery bersifat opsional — aktif otomatis bila order sudah punya data delivery.
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  // Kuncinya hanya field delivery, supaya ketikan user tidak tertimpa tiap kali order di-refetch
  // karena alasan lain (mis. packing).
  const deliveryKey = order
    ? JSON.stringify([order.id, order.deliveryDate, order.deliveryTimeSlot, order.shipping.notes])
    : null;
  useOnKeyChange(deliveryKey, () => {
    if (!order) return;
    setDeliveryDate(order.deliveryDate);
    setTimeSlot(order.deliveryTimeSlot);
    setDeliveryNotes(order.shipping.notes ?? "");
    setDeliveryEnabled(
      Boolean(order.deliveryDate || order.deliveryTimeSlot || order.shipping.notes),
    );
  });

  // Catatan internal — di-seed ulang dari data server.
  const [notes, setNotes] = useState("");
  useOnKeyChange(order ? JSON.stringify([order.id, order.note]) : null, () => {
    setNotes(order?.note ?? "");
  });

  const [shipModalOpen, setShipModalOpen] = useState(false);
  const [pendingPackItemId, setPendingPackItemId] = useState<string | null>(null);
  const [printKind, setPrintKind] = useState<"invoice" | "label" | null>(null);

  const orderId = id ?? "";
  const { can } = usePermissions();
  const canUpdate = can("order.update");
  const markPacked = useMarkOrderPacked();
  const packMutation = {
    mutate: (itemId: string) => {
      setPendingPackItemId(itemId);
      markPacked.mutate(
        { id: orderId, body: { itemId, isPacked: true } },
        {
          onError: (err) => notify.error(errorMessage(err)),
          onSettled: () => setPendingPackItemId(null),
        },
      );
    },
  };

  const updateStatus = useUpdateOrderStatus();
  const statusMutation = {
    isPending: updateStatus.isPending,
    mutate: (body: { status: OrderStatus; trackingNumber?: string }) =>
      updateStatus.mutate(
        { id: orderId, input: body },
        {
          onSuccess: (updated) => {
            notify.success(`#${updated.invoiceNumber} → ${updated.status}`, "Status updated");
            setShipModalOpen(false);
          },
          onError: (err) => notify.error(errorMessage(err)),
        },
      ),
  };

  const updateDetails = useUpdateOrderDetails();
  const deliveryMutation = {
    isPending: updateDetails.isPending,
    mutate: (body: UpdateOrderDetailsRequest) =>
      updateDetails.mutate(
        { id: orderId, body },
        {
          onSuccess: () => notify.success("Jadwal pengiriman tersimpan"),
          onError: (err) => notify.error(errorMessage(err)),
        },
      ),
  };
  const notesMutation = {
    mutate: (note: string) =>
      updateDetails.mutate(
        { id: orderId, body: { note } },
        {
          onSuccess: () => notify.success("Notes saved"),
          onError: (err) => notify.error(errorMessage(err)),
        },
      ),
  };

  if (isLoading) {
    return (
      <Container size="lg">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  if (isError || !order) {
    return (
      <Container size="lg">
        <PageHeader title="Order not found" subtitle={error ? errorMessage(error) : undefined} />
        <Button
          variant="default"
          leftSection={<IconArrowLeft size={16} />}
          onClick={() => navigate("/orders")}
        >
          Back to orders
        </Button>
      </Container>
    );
  }

  const packedCount = order.items.filter((i) => i.isPacked ?? false).length;
  const totalItems = order.items.length;
  const allPacked = packedCount === totalItems;
  const isEditableWizard =
    canUpdate && (order.status === "pending" || order.status === "processing");
  // Order di status terminal: packing, jadwal delivery, dan catatan internal
  // semuanya read-only (server menolak PATCH/mark-as-packed dengan 400). Sama untuk admin
  // tanpa order.update.
  const readOnly = !canUpdate || order.status === "completed" || order.status === "cancelled";

  const nextAction = NEXT_STATUS_ACTION[order.status];
  const NextActionIcon = nextAction?.icon;

  const handleFinalAction = () => {
    if (!nextAction) return;
    if (nextAction.next === "shipped") {
      setShipModalOpen(true);
      return;
    }
    statusMutation.mutate({ status: nextAction.next });
  };

  const handleConfirmShip = (trackingNumber: string) => {
    statusMutation.mutate({ status: "shipped", trackingNumber });
  };

  const handleSaveDelivery = () => {
    const body: UpdateOrderDetailsRequest = {};
    if (deliveryDate) body.deliveryDate = deliveryDate;
    if (timeSlot) body.deliveryTimeSlot = timeSlot;
    if (deliveryNotes.trim()) body.deliveryNotes = deliveryNotes.trim();
    deliveryMutation.mutate(body);
  };

  const handleNotesBlur = () => {
    if (notes === (order.note ?? "")) return; // tak berubah → jangan spam request
    notesMutation.mutate(notes);
  };

  return (
    <Container size="lg">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/orders")}>
          Orders
        </Anchor>
        <Text size="sm" c="dimmed">
          #{order.invoiceNumber}
        </Text>
      </Breadcrumbs>

      <PageHeader
        title={`Order #${order.invoiceNumber}`}
        subtitle={`Placed ${formatDate(order.orderDate)}`}
        actions={
          <Group gap="sm">
            <StatusBadge status={order.status} />
            <Button
              variant="default"
              leftSection={<IconPrinter size={16} />}
              onClick={() => setPrintKind("label")}
            >
              Print label
            </Button>
            <Button
              variant="default"
              leftSection={<IconReceipt size={16} />}
              onClick={() => setPrintKind("invoice")}
            >
              Print invoice
            </Button>
          </Group>
        }
      />

      {order.status === "cancelled" && (
        <Alert
          mb="lg"
          color="red"
          icon={<IconAlertTriangle size={18} />}
          title="Order was cancelled"
        >
          <Text size="sm">
            This order has been cancelled. Fulfillment steps can only be reviewed.
          </Text>
        </Alert>
      )}

      <Grid gap="md">
        {/* Kolom kiri — wizard pemenuhan order */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Card withBorder>
            <Stepper
              active={active}
              onStepClick={setActive}
              allowNextStepsSelect={!isEditableWizard}
            >
              {/* LANGKAH 1 — Pack */}
              <Stepper.Step label="Pack" description="Pack items">
                <Group justify="space-between" mt="md" mb="md">
                  <Title order={4}>Pack items</Title>
                  <Badge size="lg" variant="light">
                    {packedCount}/{totalItems} packed
                  </Badge>
                </Group>
                {canUpdate && order.status === "pending" && (
                  <Alert
                    mb="md"
                    color="blue"
                    icon={<IconSettings size={18} />}
                    title="Order not processed yet"
                  >
                    <Stack gap="sm">
                      <Text size="sm">
                        Klik "Start processing" dulu sebelum item bisa ditandai packed.
                      </Text>
                      <Button
                        leftSection={<IconSettings size={16} />}
                        loading={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ status: "processing" })}
                      >
                        Start processing
                      </Button>
                    </Stack>
                  </Alert>
                )}
                <PackChecklist
                  items={order.items}
                  onMarkPacked={readOnly ? undefined : (itemId) => packMutation.mutate(itemId)}
                  pendingItemId={pendingPackItemId}
                  disabled={order.status === "pending"}
                />
                {canUpdate && order.status === "processing" && !allPacked && (
                  <Text size="sm" c="dimmed" mt="md">
                    Tandai semua item sebagai packed untuk lanjut ke Review.
                  </Text>
                )}
              </Stepper.Step>

              {/* LANGKAH 2 — Review */}
              <Stepper.Step label="Review" description="Confirm details">
                <Stack gap="lg" mt="md">
                  <Grid gap="md">
                    <Grid.Col span={{ base: 12, md: 6 }}>
                      <Card withBorder h="100%">
                        <Title order={4} mb="md">
                          Customer
                        </Title>
                        <Group gap="sm" mb="md" wrap="nowrap">
                          <CustomerAvatar name={order.buyer.name} />
                          <Stack gap={0}>
                            <Text size="sm" fw={500}>
                              {order.buyer.name}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {order.buyer.email ?? "—"}
                            </Text>
                          </Stack>
                        </Group>
                        <Group gap="xl">
                          <InfoField label="Phone" value={order.buyer.phone ?? ""} />
                        </Group>
                        <Button
                          variant="light"
                          mt="md"
                          disabled={!order.buyer.email}
                          onClick={() =>
                            navigate(`/customers?q=${encodeURIComponent(order.buyer.email ?? "")}`)
                          }
                        >
                          View customer profile
                        </Button>
                      </Card>
                    </Grid.Col>
                    <Grid.Col span={{ base: 12, md: 6 }}>
                      <Card withBorder h="100%">
                        <Title order={4} mb="md">
                          Shipping address
                        </Title>
                        <Stack gap={2} mb="md">
                          <Text size="sm" fw={500}>
                            {order.shipping.recipientName || order.buyer.name}
                          </Text>
                          <Text size="sm" c="dimmed">
                            {order.shipping.address}
                          </Text>
                          <Text size="sm" c="dimmed">
                            {order.shipping.city}
                          </Text>
                        </Stack>
                        <Group gap="xl" mb="md">
                          <InfoField label="Province" value={order.shipping.province} />
                          <InfoField label="Post code" value={order.shipping.postalCode} />
                        </Group>
                        <InfoField label="Tracking" value={order.trackingNumber ?? ""} />
                      </Card>
                    </Grid.Col>
                  </Grid>

                  <div>
                    <Title order={4} mb="md">
                      Packed items
                    </Title>
                    <PackChecklist items={order.items} />
                  </div>

                  <div>
                    <Title order={4} mb="md">
                      Order items
                    </Title>
                    <Table.ScrollContainer minWidth={400}>
                      <Table verticalSpacing="sm">
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Product</Table.Th>
                            <Table.Th ta="center">Qty</Table.Th>
                            <Table.Th ta="right">Price</Table.Th>
                            <Table.Th ta="right">Subtotal</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {order.items.map((item) => (
                            <Table.Tr key={item.id}>
                              <Table.Td>
                                <Stack gap={2}>
                                  <Text size="sm">{itemDisplayName(item)}</Text>
                                  <Text size="xs" c="dimmed">
                                    {item.sku}
                                  </Text>
                                </Stack>
                              </Table.Td>
                              <Table.Td ta="center">{item.quantity}</Table.Td>
                              <Table.Td ta="right">{formatCurrency(item.unitPrice)}</Table.Td>
                              <Table.Td ta="right">{formatCurrency(item.lineTotal)}</Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </Table.ScrollContainer>

                    <Divider my="md" />

                    <Stack gap="xs" align="flex-end">
                      <>
                        <Group gap="xl">
                          <Text size="sm" c="dimmed">
                            Subtotal
                          </Text>
                          <Text size="sm" w={140} ta="right">
                            {formatCurrency(order.subtotal)}
                          </Text>
                        </Group>
                        <Group gap="xl">
                          <Text size="sm" c="dimmed">
                            Shipping
                          </Text>
                          <Text size="sm" w={140} ta="right">
                            {formatCurrency(order.shippingAmount)}
                          </Text>
                        </Group>
                        {order.discountAmount > 0 && (
                          <Group gap="xl">
                            <Text size="sm" c="dimmed">
                              Discount
                            </Text>
                            <Text size="sm" w={140} ta="right">
                              -{formatCurrency(order.discountAmount)}
                            </Text>
                          </Group>
                        )}
                      </>
                      <Group gap="xl">
                        <Text fw={700}>Total</Text>
                        <Text fw={700} w={140} ta="right">
                          {formatCurrency(order.total)}
                        </Text>
                      </Group>
                    </Stack>
                  </div>
                </Stack>
              </Stepper.Step>

              {/* LANGKAH 3 — Delivery */}
              <Stepper.Step label="Delivery" description="Schedule & ship">
                <Stack gap="md" mt="md">
                  <Group gap="xs">
                    <IconTruck size={20} />
                    <Title order={4}>Delivery</Title>
                  </Group>

                  {readOnly ? (
                    order.deliveryDate || order.deliveryTimeSlot || order.shipping.notes ? (
                      <Group gap="xl">
                        <InfoField label="Delivery date" value={formatDate(order.deliveryDate)} />
                        <InfoField
                          label="Time slot"
                          value={
                            order.deliveryTimeSlot ? TIME_SLOT_LABEL[order.deliveryTimeSlot] : ""
                          }
                        />
                        <InfoField label="Delivery notes" value={order.shipping.notes ?? ""} />
                      </Group>
                    ) : (
                      <Text c="dimmed">No delivery scheduled yet.</Text>
                    )
                  ) : (
                    <Stack gap="sm">
                      <Switch
                        label="Schedule delivery"
                        description="Optional step — turn off if delivery is not scheduled yet."
                        checked={deliveryEnabled}
                        onChange={(e) => setDeliveryEnabled(e.currentTarget.checked)}
                      />

                      {deliveryEnabled && (
                        <Stack gap="sm">
                          <Group grow align="flex-start">
                            <DateInput
                              label="Delivery date"
                              placeholder="Pick delivery date"
                              valueFormat="DD MMM YYYY"
                              leftSection={<IconCalendar size={16} />}
                              value={deliveryDate}
                              onChange={(val) => setDeliveryDate(val ?? null)}
                            />
                            <Select
                              label="Time slot"
                              placeholder="Pick a slot"
                              data={TIME_SLOT_OPTIONS}
                              leftSection={<IconClock size={16} />}
                              value={timeSlot}
                              onChange={(val) => setTimeSlot((val as DeliveryTimeSlot) ?? null)}
                            />
                          </Group>
                          <TextInput
                            label="Delivery notes"
                            placeholder="mis. Titip ke satpam"
                            value={deliveryNotes}
                            onChange={(e) => setDeliveryNotes(e.currentTarget.value)}
                          />
                          <Group justify="flex-end">
                            <Button
                              variant="light"
                              loading={deliveryMutation.isPending}
                              onClick={handleSaveDelivery}
                            >
                              Save schedule
                            </Button>
                          </Group>
                        </Stack>
                      )}
                    </Stack>
                  )}
                </Stack>
              </Stepper.Step>

              <Stepper.Completed>
                <Stack gap="xs" mt="md" align="center" py="lg">
                  <IconCircleCheck size={48} color="var(--mantine-color-green-6)" />
                  <Title order={4}>Order completed</Title>
                </Stack>
              </Stepper.Completed>
            </Stepper>

            {/* Navigasi antar-langkah (hanya saat masih di dalam wizard) */}
            {active < 3 && (
              <Group justify="space-between" mt="xl">
                <Button
                  variant="default"
                  leftSection={<IconArrowLeft size={16} />}
                  onClick={() => setActive((s) => s - 1)}
                  disabled={active === 0}
                >
                  Back
                </Button>
                {active < 2 && (
                  <Button
                    rightSection={<IconArrowRight size={16} />}
                    onClick={() => setActive((s) => s + 1)}
                    disabled={active === 0 && isEditableWizard && !allPacked}
                  >
                    Next
                  </Button>
                )}
                {/* Aksi akhir langkah Delivery — menyesuaikan status saat ini. */}
                {canUpdate && active === 2 && nextAction && NextActionIcon && (
                  <Button
                    leftSection={<NextActionIcon size={16} />}
                    loading={statusMutation.isPending}
                    onClick={handleFinalAction}
                  >
                    {nextAction.label}
                  </Button>
                )}
              </Group>
            )}
          </Card>
        </Grid.Col>

        {/* Kolom kanan — internal notes, selalu terlihat */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Card withBorder>
            <Title order={4} mb="md">
              Notes
            </Title>
            <Textarea
              placeholder="Add an internal note about this order…"
              autosize
              minRows={3}
              value={notes}
              onChange={(e) => setNotes(e.currentTarget.value)}
              onBlur={handleNotesBlur}
              disabled={readOnly}
            />
            <Text size="xs" c="dimmed" mt="xs">
              Notes save when you click away.
            </Text>
          </Card>
        </Grid.Col>
      </Grid>

      <ShipOrderModal
        opened={shipModalOpen}
        onClose={() => setShipModalOpen(false)}
        onConfirm={handleConfirmShip}
        loading={statusMutation.isPending}
      />
      <PrintDocumentModal
        opened={printKind !== null}
        onClose={() => setPrintKind(null)}
        kind={printKind ?? "invoice"}
        orderIds={[order.id]}
      />
    </Container>
  );
}
