import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Center, Group, Loader, Modal, Stack, Textarea, TextInput } from "@mantine/core";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useSaveSupplier, useSupplier } from "@/presentation/hooks/purchasing";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { type SupplierFormData, supplierSchema } from "./supplierSchema";

interface SupplierModalProps {
  opened: boolean;
  /** Ada → mode edit (PATCH), modal fetch detail sendiri. Tidak ada → mode create (POST). */
  supplierId?: string;
  onClose: () => void;
}

export function SupplierModal({ opened, supplierId, onClose }: SupplierModalProps) {
  const isEditing = Boolean(supplierId);

  const detailQuery = useSupplier(supplierId, opened);
  const initial = detailQuery.data;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<SupplierFormData>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: "",
      contactPerson: "",
      phone: "",
      email: "",
      note: "",
    },
  });

  useEffect(() => {
    if (!opened) return;
    reset({
      name: initial?.name ?? "",
      contactPerson: initial?.contactPerson ?? "",
      phone: initial?.phone ?? "",
      email: initial?.email ?? "",
      note: initial?.note ?? "",
    });
  }, [opened, initial, reset]);

  const mutation = useSaveSupplier();

  const onSubmit = (data: SupplierFormData) => {
    mutation.mutate(
      { id: supplierId, values: data },
      {
        onSuccess: () => {
          notify.success(isEditing ? "Supplier diperbarui" : "Supplier dibuat");
          onClose();
        },
        onError: (error) => {
          if (applyServerErrors(error, setError)) return;
          notify.error(errorMessage(error));
        },
      },
    );
  };

  const isLoadingDetail = isEditing && detailQuery.isLoading;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEditing ? "Edit supplier" : "Add supplier"}
      centered
    >
      {isLoadingDetail ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Stack gap="md">
            <TextInput
              label="Supplier name"
              placeholder="e.g. Jati Makmur Furniture"
              required
              {...register("name")}
              error={errors.name?.message}
            />
            <Group grow align="flex-start">
              <TextInput
                label="Contact person"
                placeholder="e.g. Bambang Sutrisno"
                {...register("contactPerson")}
                error={errors.contactPerson?.message}
              />
              <TextInput
                label="Phone"
                placeholder="0812-3456-7890"
                {...register("phone")}
                error={errors.phone?.message}
              />
            </Group>
            <TextInput
              label="Email"
              placeholder="e.g. sales@supplier.com"
              type="email"
              {...register("email")}
              error={errors.email?.message}
            />
            <Textarea
              label="Notes"
              placeholder="Catatan internal (lead time, minimum order, dsb.)"
              autosize
              minRows={2}
              {...register("note")}
              error={errors.note?.message}
            />

            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
                {isEditing ? "Save changes" : "Add supplier"}
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
