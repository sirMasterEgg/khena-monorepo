import { zodResolver } from "@hookform/resolvers/zod";
import type { ColorDto } from "@khena/shared";
import { Button, ColorInput, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateColor, useUpdateColor } from "../../hooks/colors";
import { applyServerErrors } from "../../lib/form-errors";
import { notifyError, notifySuccess } from "../../lib/notify";

const schema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(60, "Nama maksimal 60 karakter"),
  hexCode: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Format harus #RRGGBB"),
});
type Values = z.infer<typeof schema>;

export function ColorFormModal({
  opened,
  color,
  onClose,
}: {
  opened: boolean;
  color: ColorDto | null;
  onClose: () => void;
}) {
  const create = useCreateColor();
  const update = useUpdateColor();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", hexCode: "#000000" },
  });

  useEffect(() => {
    if (opened)
      reset(
        color ? { name: color.name, hexCode: color.hexCode } : { name: "", hexCode: "#000000" },
      );
  }, [opened, color, reset]);

  async function onSubmit(values: Values) {
    try {
      if (color) await update.mutateAsync({ id: color.id, input: values });
      else await create.mutateAsync(values);
      notifySuccess("Warna disimpan");
      onClose();
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={color ? "Ubah warna" : "Tambah warna"}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <TextInput label="Nama" error={errors.name?.message} {...register("name")} />
          <Controller
            control={control}
            name="hexCode"
            render={({ field }) => (
              <ColorInput
                label="Kode warna"
                format="hex"
                value={field.value}
                onChange={field.onChange}
                error={errors.hexCode?.message}
              />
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
