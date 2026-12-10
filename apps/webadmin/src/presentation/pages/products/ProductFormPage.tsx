import { zodResolver } from "@hookform/resolvers/zod";
import { VARIANT_VISIBILITIES } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Card,
  Group,
  NumberInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { IconTrash } from "@tabler/icons-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { statusLabel } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { useColors } from "../../hooks/colors";
import { useCreateProduct } from "../../hooks/products";
import { applyServerErrors } from "../../lib/form-errors";
import { notifyError, notifySuccess } from "../../lib/notify";
import { ProductInfoFields } from "./ProductInfoFields";
import { type CreateProductValues, createProductSchema } from "./product-schema";

const emptyVariant = {
  sku: "",
  colorId: null,
  price: 0,
  compareAtPrice: null,
  visibility: "visible" as const,
  initialStock: 0,
};

export function ProductFormPage() {
  const navigate = useNavigate();
  const create = useCreateProduct();
  const colors = useColors({ page: 1, limit: 100 });
  const {
    register,
    control,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<CreateProductValues>({
    resolver: zodResolver(createProductSchema),
    defaultValues: {
      categoryId: "",
      name: "",
      slug: "",
      baseSku: "",
      description: "",
      materials: "",
      status: "draft",
      weightGrams: undefined,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      minStockAlert: 0,
      variants: [{ ...emptyVariant }],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "variants" });
  const baseSku = watch("baseSku");

  async function onSubmit(values: CreateProductValues) {
    try {
      const created = await create.mutateAsync({
        ...values,
        slug: values.slug || undefined,
        materials: values.materials || null,
        variants: values.variants.map((v) => ({ ...v, colorId: v.colorId || null })),
      });
      notifySuccess("Produk disimpan");
      navigate(`/products/${created.id}`);
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <PageHeader
        title="Tambah produk"
        actions={
          <Button type="submit" loading={create.isPending}>
            Simpan produk
          </Button>
        }
      />
      <Stack>
        <Card withBorder>
          <ProductInfoFields
            control={control as never}
            register={register as never}
            errors={errors as never}
            nameValue={watch("name")}
          />
        </Card>
        <Card withBorder>
          <Group justify="space-between" mb="sm">
            <Title order={4}>Varian</Title>
            <Button
              variant="light"
              size="compact-sm"
              onClick={() =>
                append({ ...emptyVariant, sku: baseSku ? `${baseSku.toUpperCase()}-` : "" })
              }
              disabled={fields.length >= 50}
            >
              Tambah varian
            </Button>
          </Group>
          {errors.variants?.message && (
            <Text c="red" size="sm">
              {errors.variants.message}
            </Text>
          )}
          <Stack>
            {fields.map((field, index) => (
              <Card key={field.id} withBorder p="sm" data-testid={`variant-row-${index}`}>
                <Group align="flex-start" grow>
                  <TextInput
                    label="SKU varian"
                    error={errors.variants?.[index]?.sku?.message}
                    {...register(`variants.${index}.sku`, {
                      setValueAs: (v: string) => v.toUpperCase(),
                    })}
                  />
                  <Controller
                    control={control}
                    name={`variants.${index}.colorId`}
                    render={({ field: f }) => (
                      <Select
                        label="Warna"
                        placeholder="Tanpa warna"
                        clearable
                        data={colors.data?.data.map((c) => ({ value: c.id, label: c.name })) ?? []}
                        value={f.value}
                        onChange={f.onChange}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`variants.${index}.price`}
                    render={({ field: f }) => (
                      <NumberInput
                        label="Harga (Rp)"
                        min={1}
                        allowDecimal={false}
                        value={f.value || ""}
                        onChange={(v) => f.onChange(v === "" ? undefined : Number(v))}
                        error={errors.variants?.[index]?.price?.message}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`variants.${index}.compareAtPrice`}
                    render={({ field: f }) => (
                      <NumberInput
                        label="Harga coret"
                        min={1}
                        allowDecimal={false}
                        value={f.value ?? ""}
                        onChange={(v) => f.onChange(v === "" ? null : Number(v))}
                        error={errors.variants?.[index]?.compareAtPrice?.message}
                      />
                    )}
                  />
                </Group>
                <Group mt="xs" align="flex-end">
                  <Controller
                    control={control}
                    name={`variants.${index}.visibility`}
                    render={({ field: f }) => (
                      <Select
                        label="Tampilan"
                        allowDeselect={false}
                        data={VARIANT_VISIBILITIES.map((value) => ({
                          value,
                          label: statusLabel(value),
                        }))}
                        value={f.value}
                        onChange={(v) => f.onChange(v ?? "visible")}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`variants.${index}.initialStock`}
                    render={({ field: f }) => (
                      <NumberInput
                        label="Stok awal"
                        min={0}
                        allowDecimal={false}
                        value={f.value}
                        onChange={(v) => f.onChange(Number(v) || 0)}
                        error={errors.variants?.[index]?.initialStock?.message}
                      />
                    )}
                  />
                  {fields.length > 1 && (
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      aria-label={`Hapus varian ${index + 1}`}
                      onClick={() => remove(index)}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  )}
                </Group>
              </Card>
            ))}
          </Stack>
        </Card>
      </Stack>
    </form>
  );
}
