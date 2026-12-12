import type { ProductStatus } from "@khena/shared";
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Center,
  Checkbox,
  Container,
  Grid,
  Group,
  Loader,
  Menu,
  Pagination,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import {
  IconAlertTriangle,
  IconDots,
  IconDownload,
  IconPencil,
  IconPlus,
  IconSearch,
  IconStack2,
  IconUpload,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { PRODUCT_SORT_OPTIONS } from "@/application/catalog/product.use-cases";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { useCategories } from "@/presentation/hooks/categories";
import {
  useBulkDeleteProducts,
  useBulkProductStatus,
  useDeleteProduct,
  useExportProducts,
  useProductStats,
  useProducts,
} from "@/presentation/hooks/products";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { useOnKeyChange } from "@/presentation/hooks/useOnKeyChange";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { DuplicateProductModal } from "./DuplicateProductModal";
import { ImportProductsModal } from "./ImportProductsModal";

const SORT_PARAMS = PRODUCT_SORT_OPTIONS;
const SORT_VALUES = Object.keys(SORT_PARAMS);

const PRODUCT_STATUSES: ProductStatus[] = ["published", "draft", "scheduled", "archived"];

function isSortKey(value: string): value is keyof typeof SORT_PARAMS {
  return value in SORT_PARAMS;
}

function isProductStatus(value: string | null): value is ProductStatus {
  return PRODUCT_STATUSES.includes(value as ProductStatus);
}

export function ProductsList() {
  usePageTitle("Products");
  const navigate = useNavigate();

  const [filters, setFilters] = useFilterParams({
    q: "",
    status: "all",
    category: "all",
    sort: "",
    page: 1,
  });

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [importOpened, setImportOpened] = useState(false);
  const [duplicateSource, setDuplicateSource] = useState<{ id: string; name: string } | null>(null);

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

  // Selection tidak masuk URL — direset saat filter berubah (supaya tidak ada
  // id "selected" yang sudah tidak tampil di halaman ini), TAPI bukan saat
  // ganti halaman — selection sengaja dipertahankan lintas halaman supaya
  // bulk action bisa menyasar item dari beberapa halaman sekaligus.
  useOnKeyChange(JSON.stringify([filters.status, filters.q, filters.category]), () =>
    setSelectedIds([]),
  );

  // Opsi kategori dari API — bukan lagi derive dari data produk.
  // limit besar: dropdown butuh semua kategori, bukan 10 pertama.
  const categoriesQuery = useCategories({ page: 1, limit: 100 });
  const categoryOptions = (categoriesQuery.data?.data ?? []).map((c) => ({
    value: c.id,
    label: c.name,
  }));

  // Aturan 2.5 — user bisa mengetik ?status=ngawur, ?category=ngawur, atau
  // ?sort=ngawur di address bar.
  const activeTab: ProductStatus | "all" = isProductStatus(filters.status) ? filters.status : "all";
  // categoryOptions belum tentu sudah termuat saat render pertama — hanya
  // validasi begitu daftar kategori sudah ada, supaya tidak sempat "reset"
  // palsu selagi masih loading.
  const category =
    filters.category === "all" ||
    !categoriesQuery.data ||
    categoryOptions.some((c) => c.value === filters.category)
      ? filters.category
      : "all";
  const sort = filters.sort === "" || SORT_VALUES.includes(filters.sort) ? filters.sort : "";

  const params = {
    search: filters.q || undefined,
    categoryId: category !== "all" ? category : undefined,
    status: activeTab !== "all" ? activeTab : undefined,
    ...(isSortKey(sort) ? SORT_PARAMS[sort] : undefined),
    page: filters.page,
    limit: 10,
  };

  const { data, isLoading, isError, error } = useProducts(params);

  const products = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  // Stats agregat untuk tile & badge tab (GET /products/stats).
  // queryKey diawali "products" supaya ikut ter-refresh saat ada mutasi.
  const statsQuery = useProductStats();
  const stats = statsQuery.data;

  const tabBadge = (count: number | undefined) =>
    count === undefined ? null : (
      <Badge size="sm" circle variant="light">
        {count}
      </Badge>
    );

  // Checkbox handlers
  // Selection dipertahankan lintas halaman, jadi "select all" harus dicek
  // per-id produk yang tampil di halaman ini — bukan sekadar bandingkan
  // jumlah (selectedIds bisa berisi id dari halaman lain).
  const allOnPageSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id));
  const toggleSelectAll = () => {
    const pageIds = new Set(products.map((p) => p.id));
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) => [
        ...prev,
        ...products.map((p) => p.id).filter((id) => !prev.includes(id)),
      ]);
    }
  };

  const toggleSelectProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((pid) => pid !== id) : [...prev, id],
    );
  };

  const { can } = usePermissions();
  const canCreate = can("product.create");
  const canUpdate = can("product.update");
  const canDelete = can("product.delete");
  // Checkbox hanya berguna kalau ada aksi massal yang boleh dijalankan.
  const canSelect = canUpdate || canDelete;
  const deleteMutation = useDeleteProduct();
  const statusMutation = useBulkProductStatus();
  const bulkDeleteMutation = useBulkDeleteProducts();
  const exportMutation = useExportProducts();
  const bulkRunning = statusMutation.isPending || bulkDeleteMutation.isPending;

  const handleDelete = (id: string) =>
    deleteMutation.mutate(id, {
      onSuccess: () => notify.success("Product deleted"),
      onError: (err) => notify.error(errorMessage(err)),
    });

  // Export CSV: response blob → trigger download lewat <a> sementara.
  const handleExport = () =>
    exportMutation.mutate(undefined, {
      onSuccess: ({ blob, filename }) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        notify.success("Products exported");
      },
      onError: (err) => notify.error(errorMessage(err)),
    });

  const confirmDeleteProduct = (product: { id: string; name: string }) => {
    modals.openConfirmModal({
      title: "Delete product",
      children: (
        <Text size="sm">
          Delete <strong>{product.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () => handleDelete(product.id),
    });
  };

  /**
   * Tidak ada endpoint bulk di API — use case menjalankannya sebagai loop request
   * per item, berurutan, lalu tampilkan ringkasan sukses/gagal.
   */
  const runBulkAction = (action: "publish" | "draft" | "archive" | "delete") => {
    const ids = selectedIds;
    const onSuccess = ({ ok, failed }: { ok: number; failed: number }) => {
      setSelectedIds([]);
      if (failed === 0) {
        notify.success(`${ok} product processed`);
      } else {
        notify.error(`${ok} succeeded, ${failed} failed`);
      }
    };
    if (action === "delete") {
      bulkDeleteMutation.mutate(ids, { onSuccess });
      return;
    }
    const status: ProductStatus =
      action === "publish" ? "published" : action === "archive" ? "archived" : "draft";
    statusMutation.mutate({ ids, status }, { onSuccess });
  };

  const handleBulkAction = (action: "publish" | "draft" | "archive" | "delete") => {
    if (action === "delete") {
      modals.openConfirmModal({
        title: "Delete products",
        children: (
          <Text size="sm">
            Delete <strong>{selectedIds.length}</strong> selected product(s)? This action cannot be
            undone.
          </Text>
        ),
        labels: { confirm: "Delete", cancel: "Cancel" },
        confirmProps: { color: "red" },
        onConfirm: () => runBulkAction("delete"),
      });
      return;
    }
    runBulkAction(action);
  };

  const clearSelection = () => setSelectedIds([]);

  // Helper to format last updated
  const formatLastUpdated = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const daysAgo = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (daysAgo === 0) return "Today";
    if (daysAgo === 1) return "1 day ago";
    return `${daysAgo} days ago`;
  };

  return (
    <Container size="xl">
      <PageHeader
        title="Products"
        subtitle="Edit product details and manage all product settings"
        actions={
          <Group gap="sm">
            <IfCan code="product.create">
              <Button
                variant="default"
                leftSection={<IconUpload size={16} />}
                onClick={() => setImportOpened(true)}
              >
                Import
              </Button>
            </IfCan>
            <IfCan code="product.read">
              <Button
                variant="default"
                leftSection={<IconDownload size={16} />}
                loading={exportMutation.isPending}
                onClick={handleExport}
              >
                Export
              </Button>
            </IfCan>
            <IfCan code="product.create">
              <Button
                leftSection={<IconPlus size={16} />}
                onClick={() => navigate("/products/new")}
              >
                Add New Product
              </Button>
            </IfCan>
          </Group>
        }
      />

      <ImportProductsModal opened={importOpened} onClose={() => setImportOpened(false)} />
      <DuplicateProductModal source={duplicateSource} onClose={() => setDuplicateSource(null)} />

      {/* Bulk Actions Toolbar */}
      {selectedIds.length > 0 && (
        <Card withBorder mb="md">
          <Group justify="space-between">
            <Text fw={500} size="sm">
              {selectedIds.length} selected
            </Text>
            <Group gap="sm">
              <IfCan code="product.update">
                <Button
                  size="xs"
                  variant="default"
                  loading={bulkRunning}
                  disabled={bulkRunning}
                  onClick={() => handleBulkAction("publish")}
                >
                  Publish
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={bulkRunning}
                  onClick={() => handleBulkAction("draft")}
                >
                  Move to Draft
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={bulkRunning}
                  onClick={() => handleBulkAction("archive")}
                >
                  Archive
                </Button>
              </IfCan>
              <IfCan code="product.delete">
                <Button
                  size="xs"
                  color="red"
                  variant="light"
                  disabled={bulkRunning}
                  onClick={() => handleBulkAction("delete")}
                >
                  Delete
                </Button>
              </IfCan>
              <Button size="xs" variant="subtle" disabled={bulkRunning} onClick={clearSelection}>
                Clear
              </Button>
            </Group>
          </Group>
        </Card>
      )}

      {/* Stats Cards — dari GET /products/stats. "—" selagi loading/gagal. */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Total Products"
            value={stats?.totalProducts ?? "—"}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Total Inventory"
            value={stats?.totalInventory ?? "—"}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          {/* Hitungannya per produk, beda dengan "Variants out of stock" di halaman Stocks. */}
          <Tooltip label="Products with no stock in any variant">
            <div>
              <StatTile
                icon={<IconAlertTriangle size={20} />}
                label="Out of stocks"
                value={stats?.totalOutOfStock ?? "—"}
              />
            </div>
          </Tooltip>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconPencil size={20} />}
            label="Draft Products"
            value={stats?.totalDraft ?? "—"}
          />
        </Grid.Col>
      </Grid>

      {/* Toolbar */}
      <Card withBorder mb="md">
        <Stack gap="md">
          {/* Tabs — badge angka per status dari GET /products/stats. */}
          <Tabs
            value={activeTab}
            onChange={(val) => setFilters({ status: (val as ProductStatus | "all") ?? "all" })}
          >
            <Tabs.List>
              <Tabs.Tab value="all" rightSection={tabBadge(stats?.totalProducts)}>
                All Products
              </Tabs.Tab>
              <Tabs.Tab value="published" rightSection={tabBadge(stats?.totalPublished)}>
                Published
              </Tabs.Tab>
              <Tabs.Tab value="draft" rightSection={tabBadge(stats?.totalDraft)}>
                Draft
              </Tabs.Tab>
              <Tabs.Tab value="scheduled" rightSection={tabBadge(stats?.totalScheduled)}>
                Scheduled
              </Tabs.Tab>
              <Tabs.Tab value="archived" rightSection={tabBadge(stats?.totalArchived)}>
                Archived
              </Tabs.Tab>
            </Tabs.List>
          </Tabs>

          {/* Filters — Search + Category di kiri, Sort terpisah di kanan. */}
          <Group justify="space-between">
            <Group grow style={{ flex: 1 }} maw={600}>
              <TextInput
                placeholder="Search products..."
                leftSection={<IconSearch size={16} />}
                value={searchInput}
                onChange={(e) => setSearchInput(e.currentTarget.value)}
              />
              <Select
                placeholder="Category"
                data={categoryOptions}
                value={category === "all" ? null : category}
                onChange={(val) => setFilters({ category: val ?? "all" })}
                clearable
                searchable
              />
            </Group>
            <Select
              placeholder="Sort"
              data={[
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
                { value: "name-az", label: "Name A-Z" },
                { value: "name-za", label: "Name Z-A" },
              ]}
              value={sort === "" ? null : sort}
              onChange={(val) => setFilters({ sort: val ?? "" })}
              clearable
            />
          </Group>
        </Stack>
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
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                {canSelect && (
                  <Table.Th style={{ width: 40 }}>
                    <Checkbox
                      checked={allOnPageSelected}
                      onChange={toggleSelectAll}
                      indeterminate={
                        !allOnPageSelected && products.some((p) => selectedIds.includes(p.id))
                      }
                    />
                  </Table.Th>
                )}
                <Table.Th>Product</Table.Th>
                <Table.Th>Category</Table.Th>
                <Table.Th>Last Updated</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {products.length > 0 ? (
                products.map((product) => (
                  <Table.Tr
                    key={product.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/products/${product.id}${canUpdate ? "/edit" : ""}`)}
                  >
                    {canSelect && (
                      <Table.Td onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.includes(product.id)}
                          onChange={() => toggleSelectProduct(product.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </Table.Td>
                    )}
                    <Table.Td>
                      <Stack gap={0}>
                        <span style={{ fontWeight: 500 }}>{product.name}</span>
                        <span style={{ fontSize: "12px", color: "gray" }}>
                          SKU: {product.baseSku}
                        </span>
                      </Stack>
                    </Table.Td>
                    <Table.Td>{product.category.name}</Table.Td>
                    <Table.Td>{formatLastUpdated(product.updatedAt)}</Table.Td>
                    <Table.Td>
                      {product.status ? <StatusBadge status={product.status} /> : "—"}
                    </Table.Td>
                    <Table.Td onClick={(e) => e.stopPropagation()}>
                      {(canCreate || canUpdate || canDelete) && (
                        <Menu>
                          <Menu.Target>
                            <ActionIcon size="sm" variant="subtle">
                              <IconDots size={14} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <IfCan code="product.update">
                              <Menu.Item onClick={() => navigate(`/products/${product.id}/edit`)}>
                                Edit
                              </Menu.Item>
                            </IfCan>
                            <IfCan code="product.create">
                              <Menu.Item onClick={() => setDuplicateSource(product)}>
                                Duplicate
                              </Menu.Item>
                            </IfCan>
                            <IfCan code="product.delete">
                              <Menu.Item color="red" onClick={() => confirmDeleteProduct(product)}>
                                Delete
                              </Menu.Item>
                            </IfCan>
                          </Menu.Dropdown>
                        </Menu>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))
              ) : (
                <Table.Tr>
                  <Table.Td
                    colSpan={canSelect ? 6 : 5}
                    style={{ textAlign: "center", padding: "2rem" }}
                  >
                    No products found
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        )}

        {/* Pagination */}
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
    </Container>
  );
}
