import { PRODUCT_STATUSES, type ProductStatus } from "@khena/shared";
import { Button, Group, Image, Pagination, Select, Table, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { StatusBadge, statusLabel } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import { useCategories } from "../../hooks/categories";
import { useProducts } from "../../hooks/products";
import { formatDateTime, formatRupiah } from "../../lib/format";

export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const page = Number(params.get("page")) || 1;
  const categoryId = params.get("category") ?? undefined;
  const status = (params.get("status") as ProductStatus | null) ?? undefined;
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const [search] = useDebouncedValue(searchInput, 300);
  const categories = useCategories({ page: 1, limit: 100 });
  const { data } = useProducts({
    page,
    limit: 20,
    search: search || undefined,
    categoryId,
    status,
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
      <PageHeader
        title="Produk"
        actions={
          <IfCan code="product.create">
            <Button component={Link} to="/products/new">
              Tambah produk
            </Button>
          </IfCan>
        }
      />
      <Group mb="md">
        <TextInput
          placeholder="Cari nama / SKU"
          aria-label="Cari produk"
          value={searchInput}
          onChange={(e) => setSearchInput(e.currentTarget.value)}
        />
        <Select
          placeholder="Semua kategori"
          aria-label="Filter kategori"
          clearable
          data={categories.data?.data.map((c) => ({ value: c.id, label: c.name })) ?? []}
          value={categoryId ?? null}
          onChange={(value) => setParam("category", value)}
        />
        <Select
          placeholder="Semua status"
          aria-label="Filter status"
          clearable
          data={PRODUCT_STATUSES.map((value) => ({ value, label: statusLabel(value) }))}
          value={status ?? null}
          onChange={(value) => setParam("status", value)}
        />
      </Group>
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={60} />
            <Table.Th>Nama</Table.Th>
            <Table.Th>Base SKU</Table.Th>
            <Table.Th>Kategori</Table.Th>
            <Table.Th>Varian</Table.Th>
            <Table.Th>Stok</Table.Th>
            <Table.Th>Harga</Table.Th>
            <Table.Th>Status</Table.Th>
            <Table.Th>Diubah</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((product) => (
            <Table.Tr
              key={product.id}
              style={{ cursor: "pointer" }}
              onClick={() => navigate(`/products/${product.id}`)}
            >
              <Table.Td>
                {product.thumbnailUrl ? (
                  <Image src={product.thumbnailUrl} w={40} h={40} fit="cover" radius="sm" alt="" />
                ) : null}
              </Table.Td>
              <Table.Td>
                <Text
                  component={Link}
                  to={`/products/${product.id}`}
                  onClick={(e) => e.stopPropagation()}
                  fw={500}
                >
                  {product.name}
                </Text>
              </Table.Td>
              <Table.Td>{product.baseSku}</Table.Td>
              <Table.Td>{product.category.name}</Table.Td>
              <Table.Td>{product.variantCount}</Table.Td>
              <Table.Td c={product.totalStock === 0 ? "red" : undefined}>
                {product.totalStock}
              </Table.Td>
              <Table.Td>
                {product.minPrice === null
                  ? "-"
                  : product.minPrice === product.maxPrice
                    ? formatRupiah(product.minPrice)
                    : `${formatRupiah(product.minPrice)} – ${formatRupiah(product.maxPrice ?? product.minPrice)}`}
              </Table.Td>
              <Table.Td>
                <StatusBadge value={product.status} />
              </Table.Td>
              <Table.Td>{formatDateTime(product.updatedAt)}</Table.Td>
            </Table.Tr>
          ))}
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
