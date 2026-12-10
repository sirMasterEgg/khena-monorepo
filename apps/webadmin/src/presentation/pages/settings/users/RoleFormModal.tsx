import { zodResolver } from "@hookform/resolvers/zod";
import type { RoleDto } from "@khena/shared";
import {
  Button,
  Center,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useCreateRole, useUpdateRole } from "@/presentation/hooks/access";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { ALL_PERMISSIONS, PermissionMatrix } from "./PermissionMatrix";
import { type RoleFormData, roleFormSchema } from "./roleFormSchema";

interface RoleFormModalProps {
  opened: boolean;
  /** Ada → mode edit (PATCH). Tidak ada → mode create (POST). */
  role?: RoleDto | null;
  onClose: () => void;
  onSuccess?: () => void;
}

const emptyFormValues: RoleFormData = {
  name: "",
  description: "",
  permissions: [],
};

export function RoleFormModal({ opened, role, onClose, onSuccess }: RoleFormModalProps) {
  const isEditing = Boolean(role);
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();
  const initial = role ?? undefined;

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<RoleFormData>({
    resolver: zodResolver(roleFormSchema),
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
        description: initial.description ?? "",
        permissions: initial.permissions,
      });
    } else {
      reset(emptyFormValues);
    }
  }, [opened, initial, reset]);

  const mutation = isEditing ? updateRole : createRole;

  const onSubmit = (data: RoleFormData) => {
    const input = {
      name: data.name.trim(),
      description: data.description.trim() || null,
      permissions: data.permissions,
    };
    const callbacks = {
      onSuccess: () => {
        notify.success(isEditing ? "Role updated" : "Role created");
        onSuccess?.();
        onClose();
      },
      onError: (error: unknown) => {
        if (applyServerErrors(error, setError)) return;
        notify.error(errorMessage(error));
      },
    };
    if (role) updateRole.mutate({ id: role.id, input }, callbacks);
    else createRole.mutate(input, callbacks);
  };

  const isLoadingDetail = false;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEditing ? "Edit Role" : "New Role"}
      size="lg"
      centered
    >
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
                  placeholder="e.g. Warehouse Staff"
                  {...field}
                  error={errors.name?.message}
                />
              )}
            />

            <Controller
              name="description"
              control={control}
              render={({ field }) => (
                <Textarea label="Description" placeholder="e.g. Stock & PO access" {...field} />
              )}
            />

            <div>
              <Text size="sm" fw={500} mb="xs">
                Permissions
              </Text>
              <Controller
                name="permissions"
                control={control}
                render={({ field }) => (
                  <PermissionMatrix
                    permissions={ALL_PERMISSIONS}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>

            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
                {isEditing ? "Save changes" : "Create role"}
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
