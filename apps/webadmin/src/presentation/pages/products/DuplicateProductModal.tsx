import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Group, Modal, Stack, Text, TextInput } from "@mantine/core";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { isAppError } from "@/application/shared/app-error";
import { duplicatedSku } from "@/domain/catalog/duplicate-sku";
import { useDuplicateProduct, useProduct } from "@/presentation/hooks/products";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { type DuplicateProductFormData, duplicateProductSchema } from "./duplicateProductSchema";

/** Pesan backend → field form yang harus diperbaiki admin (teks khusus modal ini bila ada). */
const FIELD_ERRORS: Record<string, { field: keyof DuplicateProductFormData; text?: string }> = {
  "base sku already exists": { field: "baseSku" },
  "sku already exists": { field: "baseSku" },
  "invalid base sku": { field: "baseSku" },
  "invalid variant sku": { field: "baseSku" },
  "slug already exists": { field: "name", text: "Too many products already use this name." },
  "invalid slug": { field: "name", text: "Name must contain letters or numbers." },
  "invalid product name": { field: "name" },
};

interface DuplicateProductModalProps {
  /** Ada → modal terbuka untuk menduplikat produk ini. */
  source: { id: string; name: string } | null;
  onClose: () => void;
}

export function DuplicateProductModal({ source, onClose }: DuplicateProductModalProps) {
  const navigate = useNavigate();
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<DuplicateProductFormData>({
    resolver: zodResolver(duplicateProductSchema),
    defaultValues: { name: "", baseSku: "" },
  });

  useEffect(() => {
    if (source) reset({ name: `${source.name} (Copy)`, baseSku: "" });
  }, [source, reset]);

  // Detail sumber dibutuhkan untuk SKU varian (daftar produk tidak membawanya).
  const detail = useProduct(source?.id).data;
  const mutation = useDuplicateProduct();
  const baseSku = watch("baseSku");

  const onSubmit = (values: DuplicateProductFormData) => {
    if (!source) return;
    mutation.mutate(
      { id: source.id, input: values },
      {
        onSuccess: (product) => {
          notify.success("Product duplicated");
          onClose();
          navigate(`/products/${product.id}/edit`);
        },
        onError: (error) => {
          if (applyServerErrors(error, setError)) return;
          const known = isAppError(error) ? FIELD_ERRORS[error.message] : undefined;
          if (known) setError(known.field, { message: known.text ?? errorMessage(error) });
          else notify.error(errorMessage(error));
        },
      },
    );
  };

  return (
    <Modal opened={source !== null} onClose={onClose} title="Duplicate product" centered>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack gap="md">
          <TextInput label="Name" required {...register("name")} error={errors.name?.message} />
          <Controller
            control={control}
            name="baseSku"
            render={({ field }) => (
              <TextInput
                label="Base SKU"
                required
                {...field}
                onChange={(event) => field.onChange(event.currentTarget.value.toUpperCase())}
                error={errors.baseSku?.message}
              />
            )}
          />

          {detail && baseSku.trim() && (
            <Stack gap={2} data-testid="duplicate-sku-preview">
              {detail.variants.map((variant) => (
                <Text key={variant.id} size="xs" c="dimmed">
                  {duplicatedSku(variant.sku, detail.baseSku, baseSku.trim())}
                </Text>
              ))}
            </Stack>
          )}
          <Text size="xs" c="dimmed">
            The copy is saved as a draft with zero stock. Collections are not copied.
          </Text>

          <Group justify="flex-end" gap="sm">
            <Button type="button" variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
              Duplicate
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
