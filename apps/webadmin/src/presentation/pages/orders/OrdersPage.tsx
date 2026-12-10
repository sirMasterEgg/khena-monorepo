import {
  ORDER_STATUSES,
  type OrderStatus,
  PAYMENT_STATUSES,
  type PaymentStatus,
} from "@khena/shared";
import { Badge, Group, Pagination, Select, Table, Text, TextInput } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { StatusBadge, statusLabel } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { useOrders } from "../../hooks/orders";
import { formatDateTime, formatRupiah } from "../../lib/format";

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const page = Number(params.get("page")) || 1;
  const status = (params.get("status") as OrderStatus | null) ?? undefined;
  const paymentStatus = (params.get("payment") as PaymentStatus | null) ?? undefined;
  const dateFrom = params.get("from") ?? undefined;
  const dateTo = params.get("to") ?? undefined;
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const [search] = useDebouncedValue(searchInput, 300);
  const { data } = useOrders({
    page,
    limit: 20,
    status,
    paymentStatus,
    search: search || undefined,
    dateFrom,
    dateTo,
  });

  useEffect(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (search) next.set("search", search);
        else next.delete("search");
        if ((prev.get("search") ?? "") !== search) next.delete("page");
        return next;
      },
      { replace: true },
    );
  }, [search, setParams]);

  function setParam(key: string, value: string | null) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });
  }

  return (
    <>
      <PageHeader title="Order" />
      <Group mb="md" align="flex-end">
        <TextInput
          placeholder="Invoice / nama / email"
          aria-label="Cari order"
          value={searchInput}
          onChange={(e) => setSearchInput(e.currentTarget.value)}
        />
        <Select
          placeholder="Semua status"
          aria-label="Filter status"
          clearable
          data={ORDER_STATUSES.map((v) => ({ value: v, label: statusLabel(v) }))}
          value={status ?? null}
          onChange={(v) => setParam("status", v)}
        />
        <Select
          placeholder="Semua pembayaran"
          aria-label="Filter pembayaran"
          clearable
          data={PAYMENT_STATUSES.map((v) => ({ value: v, label: statusLabel(v) }))}
          value={paymentStatus ?? null}
          onChange={(v) => setParam("payment", v)}
        />
        <DatePickerInput
          type="range"
          placeholder="Rentang tanggal"
          clearable
          value={[
            dateFrom ? dayjs(dateFrom).toDate() : null,
            dateTo ? dayjs(dateTo).toDate() : null,
          ]}
          onChange={([from, to]) => {
            setParams((prev) => {
              const next = new URLSearchParams(prev);
              if (from) next.set("from", dayjs(from).format("YYYY-MM-DD"));
              else next.delete("from");
              if (to) next.set("to", dayjs(to).format("YYYY-MM-DD"));
              else next.delete("to");
              next.delete("page");
              return next;
            });
          }}
        />
      </Group>
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Invoice</Table.Th>
            <Table.Th>Tanggal</Table.Th>
            <Table.Th>Pembeli</Table.Th>
            <Table.Th>Total</Table.Th>
            <Table.Th>Status</Table.Th>
            <Table.Th>Pembayaran</Table.Th>
            <Table.Th>Item</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((order) => (
            <Table.Tr
              key={order.id}
              style={{ cursor: "pointer" }}
              onClick={() => navigate(`/orders/${order.id}`)}
            >
              <Table.Td>
                <Text
                  component={Link}
                  to={`/orders/${order.id}`}
                  onClick={(e) => e.stopPropagation()}
                  fw={500}
                >
                  {order.invoiceNumber}
                </Text>
              </Table.Td>
              <Table.Td>{formatDateTime(order.orderDate)}</Table.Td>
              <Table.Td>
                {order.buyerName}{" "}
                {order.isGuest && (
                  <Badge size="xs" variant="outline">
                    Tamu
                  </Badge>
                )}
                <Text size="xs" c="dimmed">
                  {order.buyerEmail}
                </Text>
              </Table.Td>
              <Table.Td>{formatRupiah(order.total)}</Table.Td>
              <Table.Td>
                <StatusBadge value={order.status} />
              </Table.Td>
              <Table.Td>
                <StatusBadge value={order.paymentStatus} />
              </Table.Td>
              <Table.Td>{order.itemCount}</Table.Td>
            </Table.Tr>
          ))}
          {data && data.data.length === 0 && (
            <Table.Tr>
              <Table.Td colSpan={7}>
                <Text c="dimmed" ta="center">
                  Belum ada order.
                </Text>
              </Table.Td>
            </Table.Tr>
          )}
        </Table.Tbody>
      </Table>
      {data && data.meta.totalPages > 1 && (
        <Pagination
          mt="md"
          total={data.meta.totalPages}
          value={page}
          onChange={(v) => setParam("page", String(v))}
        />
      )}
    </>
  );
}
