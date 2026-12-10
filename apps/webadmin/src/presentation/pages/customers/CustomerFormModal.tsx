import { zodResolver } from "@hookform/resolvers/zod";
import type { CustomerDto } from "@khena/shared";
import { Button, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useCreateCustomer, useUpdateCustomer } from "@/presentation/hooks/customers";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { type CustomerFormData, customerFormSchema } from "./customerFormSchema";

interface CustomerFormModalProps {
  opened: boolean;
  /** Ada → mode edit (PATCH). Tidak ada → mode create (POST). */
  initial?: { id: string; name: string; email: string; phone: string };
  onClose: () => void;
  /** Dipanggil setelah sukses, membawa customer hasil POST/PATCH. */
  onSuccess?: (customer: CustomerDto) => void;
}

export function CustomerFormModal({ opened, initial, onClose, onSuccess }: CustomerFormModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: { name: "", email: "", phone: "" },
  });

  const isEditing = Boolean(initial);

  useEffect(() => {
    if (!opened) return;
    reset({
      name: initial?.name ?? "",
      email: initial?.email ?? "",
      phone: initial?.phone ?? "",
    });
  }, [opened, initial, reset]);

  const createMutation = useCreateCustomer();
  const updateMutation = useUpdateCustomer();
  const mutation = initial ? updateMutation : createMutation;

  const handlers = {
    onSuccess: (customer: CustomerDto) => {
      notify.success(isEditing ? "Customer updated" : "Customer created");
      onSuccess?.(customer);
      onClose();
    },
    onError: (error: unknown) => {
      if (applyServerErrors(error, setError)) return;
      // Duplikat datang sebagai 409 CONFLICT — petakan ke field yang relevan
      // supaya lebih enak dipakai daripada toast.
      const message = error instanceof Error ? error.message : "";
      if (message.includes("email already exists")) {
        setError("email", { message: "Email is already in use" });
        return;
      }
      if (message.includes("phone already exists")) {
        setError("phone", { message: "Phone number is already in use" });
        return;
      }
      notify.error(errorMessage(error));
    },
  };

  const onSubmit = (data: CustomerFormData) => {
    if (initial) updateMutation.mutate({ id: initial.id, body: data }, handlers);
    else createMutation.mutate(data, handlers);
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={isEditing ? "Edit customer" : "Add customer"}
      centered
    >
      <form onSubmit={handleSubmit(onSubmit)}>
        <Stack gap="md">
          <TextInput
            label="Full name"
            placeholder="e.g. Andi Wijaya"
            required
            {...register("name")}
            error={errors.name?.message}
          />
          <TextInput
            label="Email"
            placeholder="e.g. andi@gmail.com"
            required
            type="email"
            {...register("email")}
            error={errors.email?.message}
          />
          <TextInput
            label="Phone"
            placeholder="0812-3456-7890"
            required
            inputMode="tel"
            {...register("phone")}
            error={errors.phone?.message}
          />

          <Group justify="flex-end" gap="sm">
            <Button type="button" variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
              {isEditing ? "Save changes" : "Add customer"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
