import type { RoleDto } from "@khena/shared";
import {
  ActionIcon,
  Badge,
  Card,
  Center,
  Group,
  Loader,
  Menu,
  Pagination,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconDots, IconEdit, IconSearch, IconShieldLock, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { useDeleteRole, useRoles } from "@/presentation/hooks/access";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { RoleFormModal } from "./RoleFormModal";

const ITEMS_PER_PAGE = 10;

interface RolesTabProps {
  formOpened: boolean;
  onFormOpenedChange: (opened: boolean) => void;
}

export function RolesTab({ formOpened, onFormOpenedChange }: RolesTabProps) {
  const { can } = usePermissions();

  const canEdit = can("role.update");
  const canDelete = can("role.delete");
  const canShowMenu = canEdit || canDelete;

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [editingRole, setEditingRole] = useState<RoleDto | null>(null);

  const params = {
    search: debouncedSearch || undefined,
    page,
    limit: ITEMS_PER_PAGE,
  };

  const { data, isLoading, isError, error } = useRoles(params);
  const roles = data?.data ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  const deleteMutation = useDeleteRole();

  const handleSearchChange = (value: string) => {
    setPage(1);
    setSearch(value);
  };

  const handleEdit = (role: RoleDto) => setEditingRole(role);
  const closeModal = () => {
    onFormOpenedChange(false);
    setEditingRole(null);
  };

  const confirmDelete = (role: RoleDto) => {
    modals.openConfirmModal({
      title: "Delete role",
      children: (
        <Text size="sm">
          Delete <strong>{role.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteMutation.mutate(role.id, {
          onSuccess: () => notify.success("Role deleted"),
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  return (
    <Stack gap="md">
      <Card withBorder>
        <Group>
          <TextInput
            placeholder="Search role"
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => handleSearchChange(e.currentTarget.value)}
            w={280}
          />
        </Group>
      </Card>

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
          <Table.ScrollContainer minWidth={700}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Role name</Table.Th>
                  <Table.Th>Description</Table.Th>
                  <Table.Th>Permissions</Table.Th>
                  {canShowMenu && <Table.Th style={{ width: 48 }} />}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {roles.length > 0 ? (
                  roles.map((role) => (
                    <Table.Tr
                      key={role.id}
                      onClick={canEdit && !role.isSystem ? () => handleEdit(role) : undefined}
                      style={canEdit && !role.isSystem ? { cursor: "pointer" } : undefined}
                    >
                      <Table.Td>
                        <Group gap="xs">
                          <Text fw={500}>{role.name}</Text>
                          {role.isSystem && <Badge size="xs">System</Badge>}
                        </Group>
                      </Table.Td>
                      <Table.Td>{role.description ?? <Text c="dimmed">—</Text>}</Table.Td>
                      <Table.Td>
                        {role.permissions.length > 0 ? (
                          <Badge variant="light">{role.permissions.length} permissions</Badge>
                        ) : (
                          <Badge variant="light" color="gray">
                            No permissions
                          </Badge>
                        )}
                      </Table.Td>
                      {canShowMenu && (
                        <Table.Td onClick={(e) => e.stopPropagation()}>
                          <Menu shadow="md" position="bottom-end" withinPortal>
                            <Menu.Target>
                              <ActionIcon variant="subtle" color="gray">
                                <IconDots size={16} />
                              </ActionIcon>
                            </Menu.Target>
                            <Menu.Dropdown>
                              {canEdit && !role.isSystem && (
                                <Menu.Item
                                  leftSection={<IconEdit size={16} />}
                                  onClick={() => handleEdit(role)}
                                >
                                  Edit
                                </Menu.Item>
                              )}
                              {canDelete && !role.isSystem && (
                                <Menu.Item
                                  color="red"
                                  leftSection={<IconTrash size={16} />}
                                  onClick={() => confirmDelete(role)}
                                >
                                  Delete
                                </Menu.Item>
                              )}
                            </Menu.Dropdown>
                          </Menu>
                        </Table.Td>
                      )}
                    </Table.Tr>
                  ))
                ) : (
                  <Table.Tr>
                    <Table.Td colSpan={canShowMenu ? 4 : 3}>
                      <Center py="xl">
                        <Stack align="center" gap="sm">
                          <IconShieldLock size={36} color="var(--mantine-color-gray-5)" />
                          <Text c="dimmed">
                            {debouncedSearch ? "No roles found" : "No roles yet"}
                          </Text>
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
          <Center mt="md">
            <Pagination value={page} onChange={setPage} total={totalPages} />
          </Center>
        )}
      </Card>

      <RoleFormModal
        opened={formOpened || Boolean(editingRole)}
        role={editingRole}
        onClose={closeModal}
      />
    </Stack>
  );
}
