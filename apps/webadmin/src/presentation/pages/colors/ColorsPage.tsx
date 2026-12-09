import type { ColorDto } from "@khena/shared";
import { ActionIcon, Box, Button, Group, Pagination, Table, Text, TextInput } from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconPencil, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { can } from "../../../domain/access/permission";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import { useColors, useDeleteColor } from "../../hooks/colors";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";
import { ColorFormModal } from "./ColorFormModal";

export function ColorsPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search] = useDebouncedValue(searchInput, 300);
  const [editing, setEditing] = useState<ColorDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const permissions = useSession((state) => state.me?.permissions ?? []);
  const { data } = useColors({ page, limit: 20, search: search || undefined });
  const remove = useDeleteColor();

  function confirmDelete(color: ColorDto) {
    modals.openConfirmModal({
      title: "Hapus warna",
      children: <Text size="sm">Hapus warna "{color.name}"?</Text>,
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(color.id);
          notifySuccess("Warna dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Warna"
        actions={
          <IfCan code="color.create">
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Tambah warna
            </Button>
          </IfCan>
        }
      />
      <TextInput
        mb="md"
        w={260}
        placeholder="Cari nama"
        aria-label="Cari warna"
        value={searchInput}
        onChange={(e) => setSearchInput(e.currentTarget.value)}
      />
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Warna</Table.Th>
            <Table.Th>Nama</Table.Th>
            <Table.Th>Hex</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((color) => (
            <Table.Tr key={color.id}>
              <Table.Td>
                <Box
                  w={24}
                  h={24}
                  style={{ background: color.hexCode, border: "1px solid #ccc", borderRadius: 4 }}
                  aria-label={`Swatch ${color.name}`}
                />
              </Table.Td>
              <Table.Td>{color.name}</Table.Td>
              <Table.Td>{color.hexCode}</Table.Td>
              <Table.Td>
                <Group gap={4} justify="flex-end">
                  {can(permissions, "color.update") && (
                    <ActionIcon
                      variant="subtle"
                      aria-label={`Ubah ${color.name}`}
                      onClick={() => {
                        setEditing(color);
                        setFormOpen(true);
                      }}
                    >
                      <IconPencil size={16} />
                    </ActionIcon>
                  )}
                  {can(permissions, "color.delete") && (
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Hapus ${color.name}`}
                      onClick={() => confirmDelete(color)}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {data && data.meta.totalPages > 1 && (
        <Pagination mt="md" total={data.meta.totalPages} value={page} onChange={setPage} />
      )}
      <ColorFormModal opened={formOpen} color={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
