import type { CollectionStatus } from "@khena/shared";
import {
  ActionIcon,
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
import { COLLECTION_SORT_OPTIONS } from "@/application/collection/collection.use-cases";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatTile } from "@/presentation/components/StatTile";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import {
  useBulkCollectionStatus,
  useBulkDeleteCollections,
  useCollectionStats,
  useCollections,
  useDeleteCollection,
} from "@/presentation/hooks/collections";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { useOnKeyChange } from "@/presentation/hooks/useOnKeyChange";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { STATUS } from "@/presentation/lib/constants";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

const SORT_PARAMS = COLLECTION_SORT_OPTIONS;
const SORT_VALUES = Object.keys(SORT_PARAMS);

function isSortKey(value: string): value is keyof typeof SORT_PARAMS {
  return value in SORT_PARAMS;
}

function isCollectionStatus(value: string | null): value is CollectionStatus {
  return value === "published" || value === "draft";
}

export function CollectionsList() {
  usePageTitle("Collections");
  const navigate = useNavigate();

  const [filters, setFilters] = useFilterParams({
    q: "",
    status: "",
    sort: "",
    page: 1,
  });

  // Aturan 2.5 — user bisa mengetik ?status=ngawur atau ?sort=ngawur di address bar.
  const status = isCollectionStatus(filters.status) ? filters.status : "";
  const sort = SORT_VALUES.includes(filters.sort) ? filters.sort : "";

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

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Bulk selection tidak relevan lagi begitu filter berubah — tapi TIDAK
  // direset saat ganti halaman, supaya selection lintas halaman tetap awet.
  useOnKeyChange(JSON.stringify([filters.status, filters.q]), () => setSelectedIds([]));

  const params = {
    search: filters.q || undefined,
    status: status || undefined,
    ...(isSortKey(sort) ? SORT_PARAMS[sort] : undefined),
    page: filters.page,
    limit: 10,
  };

  const { data, isLoading, isError, error } = useCollections(params);

  const collections = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  // Stats agregat untuk tile (GET /collections/stats).
  // queryKey diawali "collections" supaya ikut ter-refresh saat ada mutasi.
  const statsQuery = useCollectionStats();
  const stats = statsQuery.data;

  // Selection dipertahankan lintas halaman, jadi "select all" harus dicek
  // per-id item yang tampil di halaman ini — bukan sekadar bandingkan jumlah
  // (selectedIds bisa berisi id dari halaman lain).
  const allOnPageSelected =
    collections.length > 0 && collections.every((c) => selectedIds.includes(c.id));
  const toggleSelectAll = () => {
    const pageIds = new Set(collections.map((c) => c.id));
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) => [
        ...prev,
        ...collections.map((c) => c.id).filter((id) => !prev.includes(id)),
      ]);
    }
  };

  const toggleSelectCollection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((cid) => cid !== id) : [...prev, id],
    );
  };

  const { can } = usePermissions();
  const canUpdate = can("collection.update");
  const canDelete = can("collection.delete");
  // Checkbox hanya berguna kalau ada aksi massal yang boleh dijalankan.
  const canSelect = canUpdate || canDelete;
  const deleteMutation = useDeleteCollection();
  const statusMutation = useBulkCollectionStatus();
  const bulkDeleteMutation = useBulkDeleteCollections();
  const bulkRunning = statusMutation.isPending || bulkDeleteMutation.isPending;

  const handleDelete = (id: string) =>
    deleteMutation.mutate(id, {
      onSuccess: () => notify.success("Collection deleted"),
      onError: (err) => notify.error(errorMessage(err)),
    });

  const confirmDeleteCollection = (collection: { id: string; name: string }) => {
    modals.openConfirmModal({
      title: "Delete collection",
      children: (
        <Text size="sm">
          Delete <strong>{collection.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () => handleDelete(collection.id),
    });
  };

  /**
   * Tidak ada endpoint bulk di API — use case menjalankannya sebagai loop request
   * per item, berurutan, lalu tampilkan ringkasan sukses/gagal.
   */
  const runBulkAction = (action: "publish" | "draft" | "delete") => {
    const ids = selectedIds;
    const onSuccess = ({ ok, failed }: { ok: number; failed: number }) => {
      setSelectedIds([]);
      if (failed === 0) {
        notify.success(`${ok} collection processed`);
      } else {
        notify.error(`${ok} succeeded, ${failed} failed`);
      }
    };
    if (action === "delete") {
      bulkDeleteMutation.mutate(ids, { onSuccess });
      return;
    }
    const status: CollectionStatus = action === "publish" ? "published" : "draft";
    statusMutation.mutate({ ids, status }, { onSuccess });
  };

  const handleBulkAction = (action: "publish" | "draft" | "delete") => {
    if (action === "delete") {
      modals.openConfirmModal({
        title: "Delete collections",
        children: (
          <Text size="sm">
            Delete <strong>{selectedIds.length}</strong> selected collection(s)? This action cannot
            be undone.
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

  return (
    <Container size="xl">
      <PageHeader
        title="Collections"
        subtitle="Edit collections and manage all collections settings"
        actions={
          <IfCan code="collection.create">
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => navigate("/collections/new")}
            >
              Add Collections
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
              <IfCan code="collection.update">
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
              </IfCan>
              <IfCan code="collection.delete">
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

      {/* Stats Cards — dari GET /collections/stats. "—" selagi loading/gagal. */}
      <Grid gap="md" mb="xl">
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Total Collections"
            value={stats?.totalCollections ?? "—"}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconStack2 size={20} />}
            label="Published"
            value={stats?.published ?? "—"}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile icon={<IconPencil size={20} />} label="Draft" value={stats?.draft ?? "—"} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 3 }}>
          <StatTile
            icon={<IconBox size={20} />}
            label="Product in Collections"
            value={stats?.totalProductsInCollections ?? "—"}
          />
        </Grid.Col>
      </Grid>

      {/* Toolbar */}
      <Card withBorder mb="md">
        <Group justify="space-between">
          {/* KIRI: search + filter status */}
          <Group>
            <TextInput
              placeholder="Search collections..."
              leftSection={<IconSearch size={16} />}
              value={searchInput}
              onChange={(e) => setSearchInput(e.currentTarget.value)}
            />
            <Select
              placeholder="Status"
              data={STATUS}
              value={status || null}
              onChange={(val) => setFilters({ status: val ?? "" })}
              clearable
            />
          </Group>

          {/* KANAN: sort by — hanya opsi yang didukung API. */}
          <Select
            placeholder="Sort by"
            data={[
              { value: "newest", label: "Newest" },
              { value: "oldest", label: "Oldest" },
              { value: "name-az", label: "Name A-Z" },
            ]}
            value={sort || null}
            onChange={(val) => setFilters({ sort: val ?? "" })}
            clearable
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
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                {canSelect && (
                  <Table.Th style={{ width: 40 }}>
                    <Checkbox
                      checked={allOnPageSelected}
                      indeterminate={
                        !allOnPageSelected && collections.some((c) => selectedIds.includes(c.id))
                      }
                      onChange={toggleSelectAll}
                    />
                  </Table.Th>
                )}
                <Table.Th style={{ width: 50 }}>No</Table.Th>
                <Table.Th>Collection</Table.Th>
                <Table.Th>Products</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {collections.length > 0 ? (
                collections.map((collection, index) => (
                  <Table.Tr
                    key={collection.id}
                    style={{ cursor: "pointer" }}
                    onClick={() =>
                      navigate(`/collections/${collection.id}${canUpdate ? "/edit" : ""}`)
                    }
                  >
                    {canSelect && (
                      <Table.Td onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedIds.includes(collection.id)}
                          onChange={() => toggleSelectCollection(collection.id)}
                        />
                      </Table.Td>
                    )}
                    <Table.Td>{(filters.page - 1) * 10 + index + 1}</Table.Td>
                    <Table.Td>
                      <span style={{ fontWeight: 500 }}>{collection.name}</span>
                    </Table.Td>
                    <Table.Td>{collection.totalProducts}</Table.Td>
                    <Table.Td>
                      <StatusBadge status={collection.status} />
                    </Table.Td>
                    <Table.Td onClick={(e) => e.stopPropagation()}>
                      {(canUpdate || canDelete) && (
                        <Menu>
                          <Menu.Target>
                            <ActionIcon size="sm" variant="subtle">
                              <IconDots size={14} />
                            </ActionIcon>
                          </Menu.Target>
                          <Menu.Dropdown>
                            <IfCan code="collection.update">
                              <Menu.Item
                                onClick={() => navigate(`/collections/${collection.id}/edit`)}
                              >
                                Edit
                              </Menu.Item>
                            </IfCan>
                            <IfCan code="collection.delete">
                              <Menu.Item
                                color="red"
                                onClick={() => confirmDeleteCollection(collection)}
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
                  <Table.Td
                    colSpan={canSelect ? 6 : 5}
                    style={{ textAlign: "center", padding: "2rem" }}
                  >
                    No collections found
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
