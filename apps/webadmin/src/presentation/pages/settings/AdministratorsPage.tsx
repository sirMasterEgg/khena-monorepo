import { zodResolver } from "@hookform/resolvers/zod";
import type { AdministratorDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  PasswordInput,
  Select,
  Stack,
  Table,
  Text,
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
import {
  useAdministrators,
  useCreateAdministrator,
  useDeleteAdministrator,
  useRoles,
  useUpdateAdministrator,
} from "../../hooks/access";
import { applyServerErrors } from "../../lib/form-errors";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";

function buildSchema(editing: boolean) {
  return z
    .object({
      name: z.string().trim().min(2, "Nama minimal 2 karakter").max(255),
      email: z.email("Email tidak valid"),
      password: z.string(),
      passwordConfirm: z.string(),
      roleId: z.string().min(1, "Pilih role"),
    })
    .superRefine((v, ctx) => {
      if (!editing || v.password) {
        if (v.password.length < 8 || v.password.length > 128)
          ctx.addIssue({ code: "custom", path: ["password"], message: "Password 8–128 karakter" });
        if (v.password !== v.passwordConfirm)
          ctx.addIssue({
            code: "custom",
            path: ["passwordConfirm"],
            message: "Konfirmasi password tidak sama",
          });
      }
    });
}
type Values = z.infer<ReturnType<typeof buildSchema>>;
const BLANK: Values = { name: "", email: "", password: "", passwordConfirm: "", roleId: "" };

function AdministratorFormModal({
  opened,
  admin,
  onClose,
}: {
  opened: boolean;
  admin: AdministratorDto | null;
  onClose: () => void;
}) {
  const create = useCreateAdministrator();
  const update = useUpdateAdministrator();
  const roles = useRoles({ page: 1, limit: 100 });
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(buildSchema(Boolean(admin))), defaultValues: BLANK });

  useEffect(() => {
    if (opened)
      reset(
        admin ? { ...BLANK, name: admin.name, email: admin.email, roleId: admin.role.id } : BLANK,
      );
  }, [opened, admin, reset]);

  async function onSubmit(values: Values) {
    try {
      const input = {
        name: values.name,
        email: values.email,
        roleId: values.roleId,
        password: values.password || undefined,
      };
      if (admin) await update.mutateAsync({ id: admin.id, input });
      else await create.mutateAsync({ ...input, password: values.password });
      notifySuccess("Administrator disimpan");
      onClose();
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={admin ? "Ubah administrator" : "Tambah administrator"}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <TextInput label="Nama" error={errors.name?.message} {...register("name")} />
          <TextInput
            label="Email"
            type="email"
            error={errors.email?.message}
            {...register("email")}
          />
          <Controller
            control={control}
            name="roleId"
            render={({ field }) => (
              <Select
                label="Role"
                placeholder="Pilih role"
                data={roles.data?.data.map((r) => ({ value: r.id, label: r.name })) ?? []}
                value={field.value || null}
                onChange={(v) => field.onChange(v ?? "")}
                error={errors.roleId?.message}
              />
            )}
          />
          <PasswordInput
            label={admin ? "Password baru (opsional)" : "Password"}
            description={
              admin
                ? "Kosong = tidak diubah. Mengganti password akan mengeluarkan admin ini dari semua perangkat."
                : undefined
            }
            autoComplete="new-password"
            error={errors.password?.message}
            {...register("password")}
          />
          <PasswordInput
            label="Konfirmasi password"
            autoComplete="new-password"
            error={errors.passwordConfirm?.message}
            {...register("passwordConfirm")}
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

export function AdministratorsPage() {
  const me = useSession((state) => state.me);
  const permissions = me?.permissions ?? [];
  const { data } = useAdministrators({ page: 1, limit: 100 });
  const remove = useDeleteAdministrator();
  const [editing, setEditing] = useState<AdministratorDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function confirmDelete(admin: AdministratorDto) {
    modals.openConfirmModal({
      title: "Hapus administrator",
      children: (
        <Text size="sm">Hapus administrator "{admin.name}"? Akun login-nya akan dihapus.</Text>
      ),
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(admin.id);
          notifySuccess("Administrator dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <>
      <PageHeader
        title="Administrator"
        actions={
          <IfCan code="administrator.create">
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Tambah administrator
            </Button>
          </IfCan>
        }
      />
      <Table withTableBorder highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Nama</Table.Th>
            <Table.Th>Email</Table.Th>
            <Table.Th>Role</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((admin) => (
            <Table.Tr key={admin.id}>
              <Table.Td>{admin.name}</Table.Td>
              <Table.Td>{admin.email}</Table.Td>
              <Table.Td>{admin.role.name}</Table.Td>
              <Table.Td>
                <Group gap={4} justify="flex-end">
                  {can(permissions, "administrator.update") && (
                    <ActionIcon
                      variant="subtle"
                      aria-label={`Ubah ${admin.name}`}
                      onClick={() => {
                        setEditing(admin);
                        setFormOpen(true);
                      }}
                    >
                      <IconPencil size={16} />
                    </ActionIcon>
                  )}
                  {can(permissions, "administrator.delete") && admin.id !== me?.id && (
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Hapus ${admin.name}`}
                      onClick={() => confirmDelete(admin)}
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
      <AdministratorFormModal
        opened={formOpen}
        admin={editing}
        onClose={() => setFormOpen(false)}
      />
    </>
  );
}
