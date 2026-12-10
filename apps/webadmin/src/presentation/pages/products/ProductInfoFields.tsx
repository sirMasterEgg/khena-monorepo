import { PRODUCT_STATUSES } from "@khena/shared";
import { Group, NumberInput, Select, Stack, Textarea, TextInput } from "@mantine/core";
import { type Control, Controller, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { slugify } from "../../../domain/catalog/variant-rules";
import { statusLabel } from "../../components/LegacyStatusBadge";
import { useCategories } from "../../hooks/categories";
import type { InfoValues } from "./product-schema";

interface Props {
  control: Control<InfoValues>;
  register: UseFormRegister<InfoValues>;
  errors: FieldErrors<InfoValues>;
  nameValue: string;
  baseSkuLocked?: boolean;
}

const nullableNumber = (value: number | string) => (value === "" ? null : Number(value));

/** Bagian info + pengiriman produk. Dipakai form tambah dan tab Info di detail. */
export function ProductInfoFields({ control, register, errors, nameValue, baseSkuLocked }: Props) {
  const categories = useCategories({ page: 1, limit: 100 });
  return (
    <Stack>
      <TextInput label="Nama produk" error={errors.name?.message} {...register("name")} />
      <Group grow align="flex-start">
        <TextInput
          label="Slug"
          placeholder={slugify(nameValue) || "otomatis dari nama"}
          error={errors.slug?.message}
          {...register("slug")}
        />
        <TextInput
          label="Base SKU"
          disabled={baseSkuLocked}
          description={baseSkuLocked ? "Tidak bisa diubah setelah produk punya varian" : undefined}
          error={errors.baseSku?.message}
          {...register("baseSku", { setValueAs: (v: string) => v.toUpperCase() })}
        />
      </Group>
      <Group grow align="flex-start">
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => (
            <Select
              label="Kategori"
              placeholder="Pilih kategori"
              data={categories.data?.data.map((c) => ({ value: c.id, label: c.name })) ?? []}
              value={field.value || null}
              onChange={(value) => field.onChange(value ?? "")}
              error={errors.categoryId?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Select
              label="Status"
              allowDeselect={false}
              data={PRODUCT_STATUSES.map((value) => ({ value, label: statusLabel(value) }))}
              value={field.value}
              onChange={(value) => field.onChange(value ?? "draft")}
            />
          )}
        />
      </Group>
      <Textarea
        label="Deskripsi"
        autosize
        minRows={3}
        error={errors.description?.message}
        {...register("description")}
      />
      <TextInput label="Material" error={errors.materials?.message} {...register("materials")} />
      <Group grow align="flex-start">
        <Controller
          control={control}
          name="weightGrams"
          render={({ field }) => (
            <NumberInput
              label="Berat (gram)"
              min={1}
              allowDecimal={false}
              value={field.value}
              onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
              error={errors.weightGrams?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="minStockAlert"
          render={({ field }) => (
            <NumberInput
              label="Batas peringatan stok"
              min={0}
              allowDecimal={false}
              value={field.value}
              onChange={(v) => field.onChange(Number(v) || 0)}
              error={errors.minStockAlert?.message}
            />
          )}
        />
      </Group>
      <Group grow align="flex-start">
        {(["lengthCm", "widthCm", "heightCm"] as const).map((name) => (
          <Controller
            key={name}
            control={control}
            name={name}
            render={({ field }) => (
              <NumberInput
                label={
                  name === "lengthCm"
                    ? "Panjang (cm)"
                    : name === "widthCm"
                      ? "Lebar (cm)"
                      : "Tinggi (cm)"
                }
                min={1}
                allowDecimal={false}
                value={field.value ?? ""}
                onChange={(v) => field.onChange(nullableNumber(v))}
                error={errors[name]?.message}
              />
            )}
          />
        ))}
      </Group>
    </Stack>
  );
}
