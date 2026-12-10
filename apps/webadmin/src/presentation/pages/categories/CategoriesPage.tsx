import type { CategoryDto, CategoryStatus } from "@khena/shared";
import { CATEGORY_STATUSES } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Group,
  Loader,
  Pagination,
  Select,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconPencil, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { can } from "../../../domain/access/permission";
import { StatusBadge, statusLabel } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import { useCategories, useDeleteCategory } from "../../hooks/categories";
import { formatActor, formatDateTime } from "../../lib/format";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";
import { CategoryFormModal } from "./CategoryFormModal";

const LIMIT = 20;

export function CategoriesPage() {
  const [params, setParams] = useSearchParams();
  const me = useSession((state) => state.me);
  const page = Number(params.get("page")) || 1;
  const status = (params.get("status") as CategoryStatus | null) ?? undefined;
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const [search] = useDebouncedValue(searchInput, 300);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // Filter dan halaman disimpan di URL supaya bisa di-refresh/bookmark.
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

  const { data, isLoading, isError } = useCategories({
    page,
    limit: LIMIT,
    search: search || undefined,
    status,
  });
  const remove = useDeleteCategory();
  const permissions = me?.permissions ?? [];

  function setParam(key: string, value: string | null) {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });
  }

  function confirmDelete(category: CategoryDto) {
    modals.openConfirmModal({
      title: "Hapus kategori",
      children: (
        <Text size="sm">Hapus kategori "{category.name}"? Tindakan ini tidak bisa dibatalkan.</Text>
      ),
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(category.id);
          notifySuccess("Kategori dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Kategori"
        actions={
          <IfCan code="category.create">
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Tambah kategori
            </Button>
          </IfCan>
        }
      />
      <Group mb="md">
        <TextInput
          placeholder="Cari nama"
          aria-label="Cari kategori"
          value={searchInput}
          onChange={(e) => setSearchInput(e.currentTarget.value)}
        />
        <Select
          placeholder="Semua status"
          aria-label="Filter status"
          clearable
          data={CATEGORY_STATUSES.map((value) => ({ value, label: statusLabel(value) }))}
          value={status ?? null}
          onChange={(value) => setParam("status", value)}
        />
        {isLoading && <Loader size="sm" />}
      </Group>
      {isError && <Text c="red">Gagal memuat data.</Text>}
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Nama</Table.Th>
            <Table.Th>Slug</Table.Th>
            <Table.Th>Status</Table.Th>
            <Table.Th>Produk</Table.Th>
            <Table.Th>Diubah</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((category) => (
            <Table.Tr key={category.id}>
              <Table.Td>{category.name}</Table.Td>
              <Table.Td>{category.slug}</Table.Td>
              <Table.Td>
                <StatusBadge value={category.status} />
              </Table.Td>
              <Table.Td>{category.productCount}</Table.Td>
              <Table.Td>
                <Text size="sm">{formatDateTime(category.updatedAt)}</Text>
                <Text size="xs" c="dimmed">
                  {formatActor(category.updatedBy, me?.id)}
                </Text>
              </Table.Td>
              <Table.Td>
                <Group gap={4} justify="flex-end">
                  {can(permissions, "category.update") && (
                    <ActionIcon
                      variant="subtle"
                      aria-label={`Ubah ${category.name}`}
                      onClick={() => {
                        setEditing(category);
                        setFormOpen(true);
                      }}
                    >
                      <IconPencil size={16} />
                    </ActionIcon>
                  )}
                  {can(permissions, "category.delete") && (
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Hapus ${category.name}`}
                      onClick={() => confirmDelete(category)}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
          {data && data.data.length === 0 && (
            <Table.Tr>
              <Table.Td colSpan={6}>
                <Text c="dimmed" ta="center">
                  Belum ada kategori.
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
          onChange={(value) => setParam("page", String(value))}
        />
      )}
      <CategoryFormModal opened={formOpen} category={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
