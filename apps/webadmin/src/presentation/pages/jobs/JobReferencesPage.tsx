import type { NamedRefDto } from "@khena/shared";
import {
  ActionIcon,
  Anchor,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Container,
  Group,
  Loader,
  Menu,
  Modal,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconDots, IconEdit, IconPlus, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import {
  useCreateDepartment,
  useCreateEmploymentType,
  useDeleteDepartment,
  useDeleteEmploymentType,
  useDepartments,
  useEmploymentTypes,
  useUpdateDepartment,
  useUpdateEmploymentType,
} from "@/presentation/hooks/careers";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";

type RefTab = "departments" | "employment-types";

interface RefTableProps {
  label: string;
  query: { data: NamedRefDto[] | undefined; isLoading: boolean };
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  create: (name: string) => Promise<unknown>;
  update: (input: { id: string; name: string }) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
}

/** Tabel nama + dialog tambah/ubah; dipakai bersama oleh department dan employment type. */
function RefTable({
  label,
  query,
  canCreate,
  canUpdate,
  canDelete,
  create,
  update,
  remove,
}: RefTableProps) {
  const [editing, setEditing] = useState<NamedRefDto | "new" | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const open = (target: NamedRefDto | "new") => {
    setEditing(target);
    setName(target === "new" ? "" : target.name);
    setError(undefined);
  };

  const submit = async () => {
    const value = name.trim();
    if (!value) {
      setError("Name is required");
      return;
    }
    setSaving(true);
    try {
      if (editing === "new") await create(value);
      else if (editing) await update({ id: editing.id, name: value });
      notify.success(editing === "new" ? `${label} created` : `${label} updated`);
      setEditing(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (item: NamedRefDto) =>
    modals.openConfirmModal({
      title: `Delete ${label.toLowerCase()}`,
      children: (
        <Text size="sm">
          Delete <strong>{item.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove(item.id);
          notify.success(`${label} deleted`);
        } catch (e) {
          notify.error(errorMessage(e));
        }
      },
    });

  const items = query.data ?? [];
  const showMenu = canUpdate || canDelete;

  return (
    <Stack>
      {canCreate && (
        <Group justify="flex-end">
          <Button leftSection={<IconPlus size={16} />} onClick={() => open("new")}>
            Add {label}
          </Button>
        </Group>
      )}
      <Card withBorder p={0}>
        <Table highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Name</Table.Th>
              {showMenu && <Table.Th w={60} />}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {query.isLoading ? (
              <Table.Tr>
                <Table.Td colSpan={showMenu ? 2 : 1}>
                  <Center py="xl">
                    <Loader size="sm" />
                  </Center>
                </Table.Td>
              </Table.Tr>
            ) : items.length === 0 ? (
              <Table.Tr>
                <Table.Td colSpan={showMenu ? 2 : 1}>
                  <Center py="xl">
                    <Text c="dimmed">No {label.toLowerCase()} yet</Text>
                  </Center>
                </Table.Td>
              </Table.Tr>
            ) : (
              items.map((item) => (
                <Table.Tr key={item.id}>
                  <Table.Td>{item.name}</Table.Td>
                  {showMenu && (
                    <Table.Td>
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            aria-label={`Actions for ${item.name}`}
                          >
                            <IconDots size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          {canUpdate && (
                            <Menu.Item
                              leftSection={<IconEdit size={16} />}
                              onClick={() => open(item)}
                            >
                              Edit
                            </Menu.Item>
                          )}
                          {canDelete && (
                            <Menu.Item
                              color="red"
                              leftSection={<IconTrash size={16} />}
                              onClick={() => confirmDelete(item)}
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
            )}
          </Table.Tbody>
        </Table>
      </Card>

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? `New ${label}` : `Edit ${label}`}
        centered
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          noValidate
        >
          <Stack>
            <TextInput
              label="Name"
              required
              data-autofocus
              value={name}
              onChange={(e) => setName(e.currentTarget.value)}
              error={error}
            />
            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing === "new" ? `Create ${label.toLowerCase()}` : "Save changes"}
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}

export function JobReferencesPage() {
  usePageTitle("Departments & Employment Types");
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { tab: tabParam } = useParams();

  const canReadTypes = can("employment_type.read");
  const tab: RefTab =
    tabParam === "employment-types" && canReadTypes ? "employment-types" : "departments";

  const departments = useDepartments();
  const employmentTypes = useEmploymentTypes();
  const createDepartment = useCreateDepartment();
  const updateDepartment = useUpdateDepartment();
  const deleteDepartment = useDeleteDepartment();
  const createType = useCreateEmploymentType();
  const updateType = useUpdateEmploymentType();
  const deleteType = useDeleteEmploymentType();

  return (
    <Container size="xl" py="md">
      <Breadcrumbs mb="md">
        <Anchor component="button" type="button" onClick={() => navigate("/jobs")}>
          Jobs
        </Anchor>
        <Text size="sm" c="dimmed">
          Departments & Employment Types
        </Text>
      </Breadcrumbs>

      <PageHeader
        title="Departments & Employment Types"
        subtitle="Options used by the job position form"
      />

      <Tabs
        value={tab}
        onChange={(val) =>
          navigate(
            val === "employment-types" ? "/jobs/references/employment-types" : "/jobs/references",
          )
        }
      >
        <Tabs.List mb="md">
          <Tabs.Tab value="departments">Departments</Tabs.Tab>
          {canReadTypes && <Tabs.Tab value="employment-types">Employment Types</Tabs.Tab>}
        </Tabs.List>
        <Tabs.Panel value="departments">
          <RefTable
            label="Department"
            query={departments}
            canCreate={can("department.create")}
            canUpdate={can("department.update")}
            canDelete={can("department.delete")}
            create={createDepartment.mutateAsync}
            update={updateDepartment.mutateAsync}
            remove={deleteDepartment.mutateAsync}
          />
        </Tabs.Panel>
        {canReadTypes && (
          <Tabs.Panel value="employment-types">
            <RefTable
              label="Employment type"
              query={employmentTypes}
              canCreate={can("employment_type.create")}
              canUpdate={can("employment_type.update")}
              canDelete={can("employment_type.delete")}
              create={createType.mutateAsync}
              update={updateType.mutateAsync}
              remove={deleteType.mutateAsync}
            />
          </Tabs.Panel>
        )}
      </Tabs>
    </Container>
  );
}
