import type { OrderChannel, OrderSort, OrderStatus, OrderStatusFilter } from "@khena/shared";
import {
  Anchor,
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  Pagination,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import {
  IconChartBar,
  IconClock,
  IconCoin,
  IconDownload,
  IconReceipt,
  IconSearch,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { OrderListQuery } from "@/application/ports/order-repository.port";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import {
  AWAITING_FULFILLMENT_STATUS,
  useExportOrders,
  useOrderStats,
  useOrders,
  useUpdateOrderStatus,
} from "@/presentation/hooks/orders";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { CustomerAvatar } from "@/presentation/pages/customers/CustomerAvatar";
import { formatCurrency, formatDate } from "./format";
import { OrderRowActions } from "./OrderRowActions";
import { ShipOrderModal } from "./ShipOrderModal";
import { StatusMenu } from "./StatusMenu";

const ITEMS_PER_PAGE = 10;

type OrdersTab =
  | "all"
  | "awaiting"
  | "pending"
  | "processing"
  | "shipped"
  | "completed"
  | "cancelled";

const TAB_LABELS: Record<OrdersTab, string> = {
  all: "All Orders",
  awaiting: "Awaiting fulfilment",
  pending: "Pending",
  processing: "Processing",
  shipped: "Shipped",
  completed: "Completed",
  cancelled: "Cancelled",
};

const TAB_ORDER: OrdersTab[] = [
  "all",
  "awaiting",
  "pending",
  "processing",
  "shipped",
  "completed",
  "cancelled",
];

/** Nilai tab UI → nilai `status` API. */
const TAB_TO_STATUS: Record<Exclude<OrdersTab, "all">, OrderStatusFilter> = {
  awaiting: AWAITING_FULFILLMENT_STATUS,
  pending: "pending",
  processing: "processing",
  shipped: "shipped",
  completed: "completed",
  cancelled: "cancelled",
};

const CHANNEL_LABELS: Record<OrderChannel, string> = {
  online: "Online",
  order_sales: "Order sales",
  pos: "POS",
  marketplace: "Marketplace",
};

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "total", label: "Highest total" },
];
const SORT_VALUES = SORT_OPTIONS.map((o) => o.value);

export function OrdersList() {
  usePageTitle("Orders");
  const navigate = useNavigate();

  const [filters, setFilters] = useFilterParams({
    q: "",
    status: "all",
    sort: "newest",
    page: 1,
  });

  // Aturan 2.5 — user bisa mengetik ?status=ngawur atau ?sort=ngawur di address bar.
  const tab: OrdersTab = TAB_ORDER.includes(filters.status as OrdersTab)
    ? (filters.status as OrdersTab)
    : "all";
  const sort: OrderSort = SORT_VALUES.includes(filters.sort)
    ? (filters.sort as OrderSort)
    : "newest";

  // Resep search dari Batch 0.4.
  const [searchInput, setSearchInput] = useState(filters.q);
  const [debouncedInput] = useDebouncedValue(searchInput, 300);
  useEffect(() => {
    if (debouncedInput !== filters.q) {
      setFilters({ q: debouncedInput }, { replace: true });
    }
  }, [debouncedInput, filters.q, setFilters]);
  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);

  // Order yang sedang menunggu tracking number sebelum di-set ke "shipped".
  const [shipTarget, setShipTarget] = useState<string | null>(null);

  const params: OrderListQuery = {
    search: filters.q || undefined,
    status: tab === "all" ? undefined : TAB_TO_STATUS[tab],
    sort,
    page: filters.page,
    limit: ITEMS_PER_PAGE,
  };

  const { data, isLoading, isError, error } = useOrders(params);
  const orders = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  // queryKey diawali "orders" supaya satu invalidateQueries({ queryKey: ["orders"] })
  // menyegarkan list + stats + detail sekaligus.
  const statsQuery = useOrderStats();
  const stats = statsQuery.data;

  // Jumlah kolom yang tampil (untuk colSpan empty state).
  const columnCount = 7;

  const updateStatus = useUpdateOrderStatus();
  const statusMutation = {
    isPending: updateStatus.isPending,
    mutate: ({
      id,
      status,
      trackingNumber,
    }: {
      id: string;
      status: OrderStatus;
      trackingNumber?: string;
    }) =>
      updateStatus.mutate(
        { id, input: { status, trackingNumber } },
        {
          onSuccess: (updated) => {
            notify.success(`#${updated.invoiceNumber} → ${updated.status}`, "Status updated");
            setShipTarget(null);
          },
          onError: (err) => notify.error(errorMessage(err)),
        },
      ),
  };

  // Transisi ke "shipped" wajib tracking number → buka modal dulu, jangan
  // kirim PATCH langsung (pasti gagal 400 tanpa itu).
  const handleChangeStatus = (id: string, status: OrderStatus) => {
    if (status === "shipped") {
      setShipTarget(id);
      return;
    }
    statusMutation.mutate({ id, status });
  };

  const handleConfirmShip = (trackingNumber: string) => {
    if (!shipTarget) return;
    statusMutation.mutate({
      id: shipTarget,
      status: "shipped",
      trackingNumber,
    });
  };

  const handleView = (id: string) => navigate(`/orders/${id}`);

  // Backend mengekspor berdasarkan `ids` (maks 50), jadi yang diekspor adalah
  // order pada halaman yang sedang tampil (10 per halaman).
  const exportMutation = useExportOrders();
  const exportCsv = () =>
    exportMutation.mutate(
      orders.map((o) => o.id),
      {
        onSuccess: ({ blob, filename }) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          notify.success("Orders exported");
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/orders")}>
          Orders
        </Anchor>
        <Text size="sm" c="dimmed">
          All Orders
        </Text>
      </Breadcrumbs>

      <PageHeader
        title="Orders"
        subtitle="Track and fulfil your customer orders"
        actions={
          <IfCan code="order.read">
            <Button
              variant="default"
              leftSection={<IconDownload size={16} />}
              loading={exportMutation.isPending}
              disabled={orders.length === 0}
              onClick={exportCsv}
            >
              Export
            </Button>
          </IfCan>
        }
      />

      {/* Stats Cards — dari GET /order-sales/stats. "—" selagi loading. */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconCoin size={20} />}
            label="Total Revenue"
            value={stats ? formatCurrency(stats.totalRevenue) : "—"}
            subtitle="Paid orders"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconReceipt size={20} />}
            label="Total Orders"
            value={stats?.totalOrders ?? "—"}
            subtitle="All time"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconChartBar size={20} />}
            label="Avg. Order Value"
            value={stats ? formatCurrency(stats.averageOrderValue) : "—"}
            subtitle="Per order"
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconClock size={20} />}
            label="Awaiting Fulfillment"
            value={stats?.awaitingFulfillment ?? "—"}
            subtitle="Pending + processing"
          />
        </Grid.Col>
      </Grid>

      {/* Status Tabs */}
      <Tabs
        value={tab}
        onChange={(val) => setFilters({ status: (val as OrdersTab) ?? "all" })}
        mb="md"
      >
        <Tabs.List>
          {TAB_ORDER.map((value) => {
            const badgeValue =
              value === "all"
                ? stats?.total.allOrders
                : value === "awaiting"
                  ? stats?.total.awaitingFulfillment
                  : stats?.total[value];
            return (
              <Tabs.Tab
                key={value}
                value={value}
                rightSection={
                  badgeValue !== undefined ? (
                    <Badge size="sm" variant="light" circle>
                      {badgeValue}
                    </Badge>
                  ) : undefined
                }
              >
                {TAB_LABELS[value]}
              </Tabs.Tab>
            );
          })}
        </Tabs.List>
      </Tabs>

      {/* Toolbar */}
      <Card withBorder mb="md">
        <Group justify="space-between">
          <TextInput
            placeholder="Search by invoice number or customer"
            leftSection={<IconSearch size={16} />}
            value={searchInput}
            onChange={(e) => setSearchInput(e.currentTarget.value)}
            w={280}
          />
          <Select
            data={SORT_OPTIONS}
            value={sort}
            onChange={(val) =>
              setFilters({
                sort: (val as OrderSort) ?? "newest",
              })
            }
            allowDeselect={false}
            leftSection={
              <Text size="sm" c="dimmed">
                Sort by:
              </Text>
            }
            leftSectionWidth={70}
            w={240}
          />
        </Group>
      </Card>

      {/* Table */}
      <Card withBorder>
        {isLoading ? (
          <Center py="xl">
            <Loader />
          </Center>
        ) : isError ? (
          <Text c="red" ta="center" py="xl">
            {errorMessage(error)}
          </Text>
        ) : (
          <Table.ScrollContainer minWidth={900}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Order</Table.Th>
                  <Table.Th>Customer</Table.Th>
                  <Table.Th>Channel</Table.Th>
                  <Table.Th>Date</Table.Th>
                  <Table.Th ta="right">Total</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th style={{ width: 48 }}>Action</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {orders.length > 0 ? (
                  orders.map((order) => {
                    return (
                      <Table.Tr
                        key={order.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => handleView(order.id)}
                      >
                        <Table.Td>
                          <Stack gap={2}>
                            <Text fw={500}>#{order.invoiceNumber}</Text>
                            <Text size="xs" c="dimmed">
                              {order.itemCount} items
                            </Text>
                          </Stack>
                        </Table.Td>
                        <Table.Td>
                          <Group gap="sm" wrap="nowrap">
                            <CustomerAvatar name={order.buyerName} />
                            <Text>{order.buyerName}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Stack gap={2}>
                            <Badge variant="light" color="gray">
                              {CHANNEL_LABELS[order.channel]}
                            </Badge>
                            {order.marketplaceName && (
                              <Text size="xs" c="dimmed">
                                {order.marketplaceName}
                              </Text>
                            )}
                          </Stack>
                        </Table.Td>
                        <Table.Td>{formatDate(order.orderDate)}</Table.Td>
                        <Table.Td>
                          <Text fw={700} ta="right">
                            {formatCurrency(order.total)}
                          </Text>
                        </Table.Td>
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          <StatusMenu
                            status={order.status}
                            paymentStatus={order.paymentStatus}
                            onChange={(status) => handleChangeStatus(order.id, status)}
                          />
                        </Table.Td>
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          <OrderRowActions
                            order={order}
                            onView={() => handleView(order.id)}
                            onChangeStatus={(status) => handleChangeStatus(order.id, status)}
                            onCancel={() =>
                              statusMutation.mutate({
                                id: order.id,
                                status: "cancelled",
                              })
                            }
                          />
                        </Table.Td>
                      </Table.Tr>
                    );
                  })
                ) : (
                  <Table.Tr>
                    <Table.Td colSpan={columnCount}>
                      <Center py="xl">
                        <Stack align="center" gap="sm">
                          <IconReceipt size={36} color="var(--mantine-color-gray-5)" />
                          <Text c="dimmed">No orders found</Text>
                        </Stack>
                      </Center>
                    </Table.Td>
                  </Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}

        {totalPages > 1 && (
          <Group justify="center" mt="md">
            <Pagination
              value={filters.page}
              onChange={(p) => setFilters({ page: p })}
              total={totalPages}
            />
          </Group>
        )}
      </Card>

      <ShipOrderModal
        opened={shipTarget !== null}
        onClose={() => setShipTarget(null)}
        onConfirm={handleConfirmShip}
        loading={statusMutation.isPending}
      />
    </Container>
  );
}
