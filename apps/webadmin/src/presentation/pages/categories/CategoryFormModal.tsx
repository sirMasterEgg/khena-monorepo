import { zodResolver } from "@hookform/resolvers/zod";
import { CATEGORY_STATUSES, type CategoryDto } from "@khena/shared";
import { Button, Group, Modal, NumberInput, Select, Stack, TextInput } from "@mantine/core";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { statusLabel } from "../../components/LegacyStatusBadge";
import { useCreateCategory, useUpdateCategory } from "../../hooks/categories";
import { applyServerErrors } from "../../lib/form-errors";
import { notifyError, notifySuccess } from "../../lib/notify";

const schema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama maksimal 120 karakter"),
  slug: z
    .string()
    .trim()
    .max(120)
    .regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Slug hanya huruf kecil, angka, dan tanda hubung"),
  status: z.enum(CATEGORY_STATUSES),
  sortOrder: z.number().int().min(0, "Urutan minimal 0"),
});
type Values = z.infer<typeof schema>;

const DEFAULTS: Values = { name: "", slug: "", status: "published", sortOrder: 0 };

/** Tambah (category kosong) dan ubah (category terisi). */
export function CategoryFormModal({
  opened,
  category,
  onClose,
}: {
  opened: boolean;
  category: CategoryDto | null;
  onClose: () => void;
}) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: DEFAULTS });

  useEffect(() => {
    if (opened) {
      reset(
        category
          ? {
              name: category.name,
              slug: category.slug,
              status: category.status,
              sortOrder: category.sortOrder,
            }
          : DEFAULTS,
      );
    }
  }, [opened, category, reset]);

  const pending = create.isPending || update.isPending;

  async function onSubmit(values: Values) {
    try {
      if (category) await update.mutateAsync({ id: category.id, input: values });
      else await create.mutateAsync(values);
      notifySuccess("Kategori disimpan");
      onClose();
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={category ? "Ubah kategori" : "Tambah kategori"}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <TextInput label="Nama" error={errors.name?.message} {...register("name")} />
          <TextInput
            label="Slug"
            placeholder="Kosongkan untuk otomatis dari nama"
            error={errors.slug?.message}
            {...register("slug")}
          />
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Select
                label="Status"
                allowDeselect={false}
                data={CATEGORY_STATUSES.map((value) => ({ value, label: statusLabel(value) }))}
                value={field.value}
                onChange={(value) => field.onChange(value ?? "published")}
              />
            )}
          />
          <Controller
            control={control}
            name="sortOrder"
            render={({ field }) => (
              <NumberInput
                label="Urutan"
                min={0}
                allowDecimal={false}
                value={field.value}
                onChange={(value) => field.onChange(Number(value) || 0)}
                error={errors.sortOrder?.message}
              />
            )}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={pending}>
              Simpan
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
