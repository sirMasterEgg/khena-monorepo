import { zodResolver } from "@hookform/resolvers/zod";
import { PERMISSION_REGISTRY, type RoleDto } from "@khena/shared";
import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPencil, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { can } from "../../../domain/access/permission";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import { useCreateRole, useDeleteRole, useRoles, useUpdateRole } from "../../hooks/access";
import { applyServerErrors } from "../../lib/form-errors";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";

const schema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(100, "Nama maksimal 100 karakter"),
  description: z.string().max(500, "Deskripsi maksimal 500 karakter"),
  permissions: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

const MODULES = Object.entries(PERMISSION_REGISTRY).map(([module, actions]) => ({
  module,
  codes: actions.map((action) => `${module}.${action}`),
}));

function RoleFormModal({
  opened,
  role,
  onClose,
}: {
  opened: boolean;
  role: RoleDto | null;
  onClose: () => void;
}) {
  const create = useCreateRole();
  const update = useUpdateRole();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", description: "", permissions: [] },
  });

  useEffect(() => {
    if (opened)
      reset(
        role
          ? { name: role.name, description: role.description ?? "", permissions: role.permissions }
          : { name: "", description: "", permissions: [] },
      );
  }, [opened, role, reset]);

  async function onSubmit(values: Values) {
    try {
      if (role)
        await update.mutateAsync({
          id: role.id,
          input: { ...values, description: values.description || null },
        });
      else await create.mutateAsync({ ...values, description: values.description || null });
      notifySuccess("Role disimpan");
      onClose();
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={role ? "Ubah role" : "Tambah role"} size="lg">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <TextInput label="Nama" error={errors.name?.message} {...register("name")} />
          <Textarea
            label="Deskripsi"
            error={errors.description?.message}
            {...register("description")}
          />
          <Controller
            control={control}
            name="permissions"
            render={({ field }) => (
              <Stack gap="xs">
                <Text size="sm" fw={500}>
                  Permission
                </Text>
                {MODULES.map(({ module, codes }) => {
                  const selected = codes.filter((code) => field.value.includes(code));
                  return (
                    <Group key={module} align="flex-start" wrap="nowrap">
                      <Checkbox
                        w={160}
                        label={module}
                        fw={600}
                        checked={selected.length === codes.length}
                        indeterminate={selected.length > 0 && selected.length < codes.length}
                        onChange={(e) =>
                          field.onChange(
                            e.currentTarget.checked
                              ? [...new Set([...field.value, ...codes])]
                              : field.value.filter((code) => !codes.includes(code)),
                          )
                        }
                      />
                      <Group>
                        {codes.map((code) => (
                          <Checkbox
                            key={code}
                            label={code.split(".")[1]}
                            aria-label={code}
                            checked={field.value.includes(code)}
                            onChange={(e) =>
                              field.onChange(
                                e.currentTarget.checked
                                  ? [...field.value, code]
                                  : field.value.filter((c) => c !== code),
                              )
                            }
                          />
                        ))}
                      </Group>
                    </Group>
                  );
                })}
              </Stack>
            )}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={create.isPending || update.isPending}>
              Simpan
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function RolesPage() {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  const { data } = useRoles({ page: 1, limit: 100 });
  const remove = useDeleteRole();
  const [editing, setEditing] = useState<RoleDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function confirmDelete(role: RoleDto) {
    modals.openConfirmModal({
      title: "Hapus role",
      children: <Text size="sm">Hapus role "{role.name}"?</Text>,
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(role.id);
          notifySuccess("Role dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Role & permission"
        actions={
          <IfCan code="role.create">
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Tambah role
            </Button>
          </IfCan>
        }
      />
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Nama</Table.Th>
            <Table.Th>Deskripsi</Table.Th>
            <Table.Th>Permission</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((role) => (
            <Table.Tr key={role.id}>
              <Table.Td>
                {role.name} {role.isSystem && <Badge size="xs">Sistem</Badge>}
              </Table.Td>
              <Table.Td>{role.description ?? "-"}</Table.Td>
              <Table.Td>{role.permissions.length}</Table.Td>
              <Table.Td>
                {!role.isSystem && (
                  <Group gap={4} justify="flex-end">
                    {can(permissions, "role.update") && (
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Ubah ${role.name}`}
                        onClick={() => {
                          setEditing(role);
                          setFormOpen(true);
                        }}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                    )}
                    {can(permissions, "role.delete") && (
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Hapus ${role.name}`}
                        onClick={() => confirmDelete(role)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    )}
                  </Group>
                )}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <RoleFormModal opened={formOpen} role={editing} onClose={() => setFormOpen(false)} />
    </>
  );
}
