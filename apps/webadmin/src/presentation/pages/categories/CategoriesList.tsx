import type { CategoryStatus } from "@khena/shared";
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Checkbox,
  Container,
  Grid,
  Group,
  Loader,
  Menu,
  Pagination,
  Select,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import {
  IconBox,
  IconDots,
  IconPencil,
  IconPlus,
  IconSearch,
  IconStack2,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { mapCategorySort } from "@/application/catalog/category.use-cases";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import {
  useBulkCategoryStatus,
  useBulkDeleteCategories,
  useCategories,
  useCategoryStats,
  useDeleteCategory,
} from "@/presentation/hooks/categories";
import { useRoomTypeOptions } from "@/presentation/hooks/room-types";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { useOnKeyChange } from "@/presentation/hooks/useOnKeyChange";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { STATUS } from "@/presentation/lib/constants";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

const ITEMS_PER_PAGE = 10;
/** Jeda sebelum ketikan di kolom search dikirim ke server. */
const SEARCH_DEBOUNCE_MS = 400;

const STATUS_VALUES = STATUS.map((s) => s.value) as string[];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name-az", label: "Name A-Z" },
  { value: "order", label: "Display order" },
];
const SORT_VALUES = SORT_OPTIONS.map((o) => o.value);

/** Ringkasan hasil operasi bulk (loop per-id, sebagian bisa gagal). */
function notifyBulkResult(
  results: PromiseSettledResult<unknown>[],
  verb: string,
  pastVerb: string,
) {
  const failed = results.filter((r) => r.status === "rejected").length;
  const succeeded = results.length - failed;

  if (failed === 0) {
    notify.success(`${succeeded} category ${pastVerb}`);
  } else if (succeeded === 0) {
    notify.error(`Failed to ${verb} ${failed} category`);
  } else {
    notify.info(`${succeeded} ${pastVerb}, ${failed} failed`);
  }
}

export function CategoriesList() {
  usePageTitle("Categories");
  const navigate = useNavigate();
  const { can } = usePermissions();
  const canUpdate = can("category.update");
  const canDelete = can("category.delete");
  // Checkbox hanya berguna kalau ada aksi massal yang boleh dijalankan.
  const canSelect = canUpdate || canDelete;
  const columnCount = canSelect ? 6 : 5;

  const [filters, setFilters] = useFilterParams({
    q: "",
    status: "all",
    roomType: "all",
    sort: "newest",
    page: 1,
  });

  const { options: roomTypeOptions } = useRoomTypeOptions();

  // Aturan 2.5 — user bisa mengetik ?status=ngawur, ?roomType=ngawur, atau
  // ?sort=ngawur di address bar. Validasi sebelum dipakai di queryKey/API/Select.
  const status = STATUS_VALUES.includes(filters.status)
    ? (filters.status as CategoryStatus)
    : "all";
  const roomTypeValues = ["all", ...roomTypeOptions.map((o) => o.value)];
  const roomType = roomTypeValues.includes(filters.roomType) ? filters.roomType : "all";
  const sortBy = SORT_VALUES.includes(filters.sort) ? filters.sort : "newest";

  // Resep search dari Batch 0.4 (OrdersList) — input tetap local state biar
  // ketikan responsif, ditulis ke URL setelah debounce pakai replace.
  const [searchInput, setSearchInput] = useState(filters.q);
  const [debouncedInput] = useDebouncedValue(searchInput, SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    if (debouncedInput !== filters.q) {
      setFilters({ q: debouncedInput }, { replace: true });
    }
  }, [debouncedInput, filters.q, setFilters]);
  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Selection bukan bagian dari URL — direset saat filter berubah supaya
  // tidak nyangkut ke baris yang sudah tidak tampil, TAPI TIDAK direset saat
  // ganti halaman — selection sengaja dipertahankan lintas halaman.
  useOnKeyChange(JSON.stringify([filters.status, filters.q, filters.roomType]), () =>
    setSelectedIds([]),
  );

  const { data, isLoading, isError, error } = useCategories({
    search: filters.q || undefined,
    status: status === "all" ? undefined : status,
    roomTypeId: roomType === "all" ? undefined : roomType,
    ...mapCategorySort(sortBy),
    page: filters.page,
    limit: ITEMS_PER_PAGE,
  });

  const categories = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  // Kartu statistik selalu angka keseluruhan — jangan hitung dari halaman aktif.
  const { data: stats } = useCategoryStats();

  const clearSelection = () => setSelectedIds([]);

  const deleteMutation = useDeleteCategory();
  const bulkDeleteMutation = useBulkDeleteCategories();
  const bulkStatusMutation = useBulkCategoryStatus();

  const isBulkPending = bulkDeleteMutation.isPending || bulkStatusMutation.isPending;

  // Selection dipertahankan lintas halaman, jadi "select all" harus dicek
  // per-id item yang tampil di halaman ini — bukan sekadar bandingkan jumlah
  // (selectedIds bisa berisi id dari halaman lain).
  const allOnPageSelected =
    categories.length > 0 && categories.every((c) => selectedIds.includes(c.id));
  const toggleSelectAll = () => {
    const pageIds = new Set(categories.map((c) => c.id));
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) => [
        ...prev,
        ...categories.map((c) => c.id).filter((id) => !prev.includes(id)),
      ]);
    }
  };

  const toggleSelectCategory = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((cid) => cid !== id) : [...prev, id],
    );
  };

  const confirmDelete = (id: string, name: string) => {
    modals.openConfirmModal({
      title: "Delete category",
      children: (
        <Text size="sm">
          Delete <strong>{name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate(id, {
          onSuccess: () => notify.success("Category deleted"),
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  const confirmBulkDelete = () => {
    modals.openConfirmModal({
      title: "Delete categories",
      children: (
        <Text size="sm">
          Delete <strong>{selectedIds.length}</strong> selected categor
          {selectedIds.length === 1 ? "y" : "ies"}? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        bulkDeleteMutation.mutate(selectedIds, {
          onSuccess: (results) => {
            notifyBulkResult(results, "delete", "deleted");
            clearSelection();
          },
        }),
    });
  };

  const handleBulkStatus = (status: CategoryStatus) => {
    bulkStatusMutation.mutate(
      { ids: selectedIds, status },
      {
        onSuccess: (results) => {
          notifyBulkResult(
            results,
            status === "published" ? "publish" : "move to draft",
            status === "published" ? "published" : "moved to draft",
          );
          clearSelection();
        },
      },
    );
  };

  return (
    <Container size="xl">
      <PageHeader
        title="Categories"
        subtitle="Manage product categories and how they appear in the SHOP menu"
        actions={
          <IfCan code="category.create">
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => navigate("/categories/new")}
            >
              Add Category
            </Button>
          </IfCan>
        }
      />

      {/* Bulk Actions Toolbar */}
      {selectedIds.length > 0 && (
        <Card withBorder mb="md">
          <Group justify="space-between">
            <Text fw={500} size="sm">
              {selectedIds.length} selected
            </Text>
            <Group gap="sm">
              <IfCan code="category.update">
                <Button
                  size="xs"
                  variant="default"
                  disabled={isBulkPending}
                  loading={bulkStatusMutation.isPending}
                  onClick={() => handleBulkStatus("published")}
                >
                  Publish
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={isBulkPending}
                  onClick={() => handleBulkStatus("draft")}
                >
                  Move to Draft
                </Button>
              </IfCan>
              <IfCan code="category.delete">
                <Button
                  size="xs"
                  color="red"
                  variant="light"
                  disabled={isBulkPending}
                  loading={bulkDeleteMutation.isPending}
                  onClick={confirmBulkDelete}
                >
                  Delete
                </Button>
              </IfCan>
              <Button size="xs" variant="subtle" onClick={clearSelection}>
                Clear
              </Button>
            </Group>
          </Group>
        </Card>
      )}

      {/* Stats Cards */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Total Categories"
            value={stats?.totalCategories ?? 0}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Published"
            value={stats?.publishedCategories ?? 0}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconPencil size={20} />}
            label="Draft"
            value={stats?.draftCategories ?? 0}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconBox size={20} />}
            label="Room Groups"
            value={stats?.roomGroups ?? 0}
          />
        </Grid.Col>
      </Grid>

      {/* Toolbar */}
      <Card withBorder mb="md">
        <Group justify="space-between">
          {/* KIRI: search + filter status + filter room type */}
          <Group>
            <TextInput
              placeholder="Search categories..."
              leftSection={<IconSearch size={16} />}
              value={searchInput}
              onChange={(e) => setSearchInput(e.currentTarget.value)}
            />
            <Select
              placeholder="Status"
              data={STATUS}
              value={status === "all" ? null : status}
              onChange={(val) => setFilters({ status: val ?? "all" })}
              clearable
            />
            {/* FILTER BARU: Room Type */}
            <Select
              placeholder="Room Type"
              data={roomTypeOptions}
              value={roomType === "all" ? null : roomType}
              onChange={(val) => setFilters({ roomType: val ?? "all" })}
              clearable
            />
          </Group>

          {/* KANAN: sort by */}
          <Select
            placeholder="Sort by"
            data={SORT_OPTIONS}
            value={sortBy === "newest" ? null : sortBy}
            onChange={(val) => setFilters({ sort: val ?? "newest" })}
            clearable
          />
        </Group>
      </Card>

      {/* Table */}
      <Card withBorder>
        <Table striped>
          <Table.Thead>
            <Table.Tr>
              {canSelect && (
                <Table.Th style={{ width: 40 }}>
                  <Checkbox
                    checked={allOnPageSelected}
                    indeterminate={
                      !allOnPageSelected && categories.some((c) => selectedIds.includes(c.id))
                    }
                    onChange={toggleSelectAll}
                  />
                </Table.Th>
              )}
              <Table.Th style={{ width: 50 }}>No</Table.Th>
              <Table.Th>Category</Table.Th>
              <Table.Th>Room Type</Table.Th>
              <Table.Th>Status</Table.Th>
              <Table.Th>Action</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isLoading ? (
              <Table.Tr>
                <Table.Td colSpan={columnCount} style={{ padding: "2rem" }}>
                  <Group justify="center">
                    <Loader size="sm" />
                  </Group>
                </Table.Td>
              </Table.Tr>
            ) : isError ? (
              <Table.Tr>
                <Table.Td colSpan={columnCount} style={{ textAlign: "center", padding: "2rem" }}>
                  <Text c="red" size="sm">
                    {errorMessage(error)}
                  </Text>
                </Table.Td>
              </Table.Tr>
            ) : categories.length > 0 ? (
              categories.map((category, index) => (
                <Table.Tr
                  key={category.id}
                  style={canUpdate ? { cursor: "pointer" } : undefined}
                  onClick={
                    canUpdate ? () => navigate(`/categories/${category.id}/edit`) : undefined
                  }
                >
                  {canSelect && (
                    <Table.Td onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.includes(category.id)}
                        onChange={() => toggleSelectCategory(category.id)}
                      />
                    </Table.Td>
                  )}
                  <Table.Td>{(filters.page - 1) * ITEMS_PER_PAGE + index + 1}</Table.Td>
                  <Table.Td>
                    <span style={{ fontWeight: 500 }}>{category.name}</span>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="outline" color="gray" radius="sm">
                      {category.roomType.name}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    <StatusBadge status={category.status} />
                  </Table.Td>
                  <Table.Td onClick={(e) => e.stopPropagation()}>
                    {(canUpdate || canDelete) && (
                      <Menu>
                        <Menu.Target>
                          <ActionIcon
                            size="sm"
                            variant="subtle"
                            aria-label={`Category menu ${category.name}`}
                          >
                            <IconDots size={14} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <IfCan code="category.update">
                            <Menu.Item onClick={() => navigate(`/categories/${category.id}/edit`)}>
                              Edit
                            </Menu.Item>
                          </IfCan>
                          <IfCan code="category.delete">
                            <Menu.Item
                              color="red"
                              onClick={() => confirmDelete(category.id, category.name)}
                            >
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
                <Table.Td colSpan={columnCount} style={{ textAlign: "center", padding: "2rem" }}>
                  No categories found
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>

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
