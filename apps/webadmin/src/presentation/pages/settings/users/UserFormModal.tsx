import { zodResolver } from "@hookform/resolvers/zod";
import type { AdministratorDto } from "@khena/shared";
import {
  Alert,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  PasswordInput,
  Select,
  Stack,
  TextInput,
} from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  useCreateAdministrator,
  useRoles,
  useUpdateAdministrator,
} from "@/presentation/hooks/access";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { makeUserFormSchema, type UserFormData } from "./userFormSchema";

interface UserFormModalProps {
  opened: boolean;
  /** Ada → mode edit (PATCH). Tidak ada → mode create (POST). */
  administrator?: AdministratorDto | null;
  onClose: () => void;
  onSuccess?: () => void;
}

const emptyFormValues: UserFormData = {
  name: "",
  email: "",
  roleId: "",
  password: "",
};

export function UserFormModal({ opened, administrator, onClose, onSuccess }: UserFormModalProps) {
  const isEditing = Boolean(administrator);
  const createAdministrator = useCreateAdministrator();
  const updateAdministrator = useUpdateAdministrator();
  const initial = administrator ?? undefined;

  const rolesQuery = useRoles({ page: 1, limit: 100 });
  const roleOptions = (rolesQuery.data?.data ?? []).map((r) => ({
    value: r.id,
    label: r.name,
  }));

  const {
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(makeUserFormSchema(isEditing)),
    defaultValues: emptyFormValues,
  });

  useEffect(() => {
    if (!opened) {
      reset(emptyFormValues);
      return;
    }
    if (initial) {
      reset({
        name: initial.name,
        email: initial.email,
        roleId: initial.role.id,
        password: "",
      });
    } else {
      reset(emptyFormValues);
    }
  }, [opened, initial, reset]);

  const password = watch("password");

  const mutation = isEditing ? updateAdministrator : createAdministrator;

  const onSubmit = (data: UserFormData) => {
    const input = {
      name: data.name.trim(),
      email: data.email.trim(),
      roleId: data.roleId,
      password: data.password,
    };
    const callbacks = {
      onSuccess: () => {
        notify.success(isEditing ? "User updated" : "User created");
        onSuccess?.();
        onClose();
      },
      onError: (error: unknown) => {
        if (applyServerErrors(error, setError)) return;
        if (
          error instanceof Error &&
          error.message.toLowerCase().includes("email already exists")
        ) {
          setError("email", { message: "Email is already used by another administrator" });
          return;
        }
        notify.error(errorMessage(error));
      },
    };
    if (administrator) updateAdministrator.mutate({ id: administrator.id, input }, callbacks);
    else createAdministrator.mutate({ ...input }, callbacks);
  };

  const isLoadingDetail = false;

  return (
    <Modal opened={opened} onClose={onClose} title={isEditing ? "Edit User" : "New User"} centered>
      {isLoadingDetail ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Stack gap="md">
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <TextInput
                  label="Name"
                  required
                  placeholder="e.g. Budi Santoso"
                  {...field}
                  error={errors.name?.message}
                />
              )}
            />

            <Controller
              name="email"
              control={control}
              render={({ field }) => (
                <TextInput
                  label="Email"
                  required
                  placeholder="e.g. budi@khena.local"
                  {...field}
                  error={errors.email?.message}
                />
              )}
            />

            <Controller
              name="roleId"
              control={control}
              render={({ field }) => (
                <Select
                  label="Role"
                  required
                  placeholder="Select role"
                  data={roleOptions}
                  value={field.value || null}
                  onChange={(val) => field.onChange(val ?? "")}
                  error={errors.roleId?.message}
                  searchable
                />
              )}
            />

            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <PasswordInput
                  label={isEditing ? "New password" : "Password"}
                  required={!isEditing}
                  placeholder={isEditing ? undefined : "Minimal 8 karakter"}
                  description={
                    isEditing
                      ? "Kosongkan jika tidak ingin mengubah password."
                      : "Minimal 8 karakter"
                  }
                  {...field}
                  error={errors.password?.message}
                />
              )}
            />

            {isEditing && password.length > 0 && (
              <Alert color="yellow" icon={<IconAlertTriangle size={16} />} title="Perhatian">
                Mengganti password akan mengeluarkan user ini dari semua sesi aktifnya.
              </Alert>
            )}

            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
                {isEditing ? "Save changes" : "Create user"}
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
