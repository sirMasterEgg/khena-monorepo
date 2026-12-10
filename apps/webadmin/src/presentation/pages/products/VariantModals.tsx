import { zodResolver } from "@hookform/resolvers/zod";
import { type AdminVariantDto, VARIANT_VISIBILITIES } from "@khena/shared";
import {
  Button,
  Drawer,
  Group,
  Modal,
  NumberInput,
  Pagination,
  Select,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { isCompareAtPriceValid, isVariantSkuValid } from "../../../domain/catalog/variant-rules";
import { statusLabel } from "../../components/LegacyStatusBadge";
import { useColors } from "../../hooks/colors";
import {
  useAdjustStock,
  useCreateVariant,
  useStockMovements,
  useUpdateVariant,
} from "../../hooks/products";
import { applyServerErrors } from "../../lib/form-errors";
import { formatDateTime } from "../../lib/format";
import { notifyError, notifySuccess } from "../../lib/notify";
import { variantFields } from "./product-schema";

const REASON_LABELS: Record<string, string> = {
  initial: "Stok awal",
  adjustment: "Penyesuaian",
  order: "Pesanan",
  order_cancel: "Pesanan dibatalkan",
};

/** Tambah (variant null) atau ubah varian. SKU hanya bisa diisi saat menambah. */
export function VariantFormModal({
  opened,
  productId,
  baseSku,
  variant,
  onClose,
}: {
  opened: boolean;
  productId: string;
  baseSku: string;
  variant: AdminVariantDto | null;
  onClose: () => void;
}) {
  const create = useCreateVariant();
  const update = useUpdateVariant();
  const colors = useColors({ page: 1, limit: 100 });
  const schema = z.object(variantFields).superRefine((value, ctx) => {
    if (!variant && !isVariantSkuValid(baseSku, value.sku))
      ctx.addIssue({ code: "custom", path: ["sku"], message: `SKU harus diawali ${baseSku}-` });
    if (!isCompareAtPriceValid(value.price, value.compareAtPrice))
      ctx.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "Harga coret harus lebih besar dari harga",
      });
  });
  type Values = z.infer<typeof schema>;
  const blank: Values = {
    sku: `${baseSku}-`,
    colorId: null,
    price: 0,
    compareAtPrice: null,
    visibility: "visible",
    initialStock: 0,
  };
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: blank });

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset hanya saat modal dibuka atau varian berganti
  useEffect(() => {
    if (opened) {
      reset(
        variant
          ? {
              sku: variant.sku,
              colorId: variant.color?.id ?? null,
              price: variant.price,
              compareAtPrice: variant.compareAtPrice,
              visibility: variant.visibility,
              initialStock: 0,
            }
          : blank,
      );
    }
  }, [opened, variant, reset]);

  async function onSubmit(values: Values) {
    try {
      if (variant) {
        await update.mutateAsync({
          id: variant.id,
          input: {
            colorId: values.colorId,
            price: values.price,
            compareAtPrice: values.compareAtPrice,
            visibility: values.visibility,
          },
        });
      } else {
        await create.mutateAsync({
          productId,
          input: { ...values, initialStock: values.initialStock },
        });
      }
      notifySuccess("Varian disimpan");
      onClose();
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title={variant ? "Ubah varian" : "Tambah varian"}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <TextInput
            label="SKU"
            disabled={Boolean(variant)}
            error={errors.sku?.message}
            {...register("sku", { setValueAs: (v: string) => v.toUpperCase() })}
          />
          <Controller
            control={control}
            name="colorId"
            render={({ field }) => (
              <Select
                label="Warna"
                placeholder="Tanpa warna"
                clearable
                data={colors.data?.data.map((c) => ({ value: c.id, label: c.name })) ?? []}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Controller
            control={control}
            name="price"
            render={({ field }) => (
              <NumberInput
                label="Harga (Rp)"
                min={1}
                allowDecimal={false}
                value={field.value || ""}
                onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
                error={errors.price?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="compareAtPrice"
            render={({ field }) => (
              <NumberInput
                label="Harga coret"
                min={1}
                allowDecimal={false}
                value={field.value ?? ""}
                onChange={(v) => field.onChange(v === "" ? null : Number(v))}
                error={errors.compareAtPrice?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="visibility"
            render={({ field }) => (
              <Select
                label="Tampilan"
                allowDeselect={false}
                data={VARIANT_VISIBILITIES.map((value) => ({ value, label: statusLabel(value) }))}
                value={field.value}
                onChange={(v) => field.onChange(v ?? "visible")}
              />
            )}
          />
          {!variant && (
            <Controller
              control={control}
              name="initialStock"
              render={({ field }) => (
                <NumberInput
                  label="Stok awal"
                  min={0}
                  allowDecimal={false}
                  value={field.value}
                  onChange={(v) => field.onChange(Number(v) || 0)}
                  error={errors.initialStock?.message}
                />
              )}
            />
          )}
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

const stockSchema = z.object({
  quantity: z
    .number("Jumlah wajib diisi")
    .int("Jumlah harus bilangan bulat")
    .refine((v) => v !== 0, "Jumlah tidak boleh 0")
    .refine((v) => Math.abs(v) <= 100_000, "Maksimal ±100.000"),
  note: z
    .string()
    .trim()
    .min(3, "Catatan minimal 3 karakter")
    .max(500, "Catatan maksimal 500 karakter"),
});
type StockValues = z.infer<typeof stockSchema>;

export function StockAdjustModal({
  variant,
  onClose,
}: {
  variant: AdminVariantDto | null;
  onClose: () => void;
}) {
  const adjust = useAdjustStock();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StockValues>({
    resolver: zodResolver(stockSchema),
    defaultValues: { quantity: undefined, note: "" },
  });
  useEffect(() => {
    if (variant) reset({ quantity: undefined, note: "" });
  }, [variant, reset]);

  async function onSubmit(values: StockValues) {
    if (!variant) return;
    try {
      await adjust.mutateAsync({ variantId: variant.id, ...values });
      notifySuccess("Stok diperbarui");
      onClose();
    } catch (error) {
      notifyError(error);
    }
  }

  return (
    <Modal opened={variant !== null} onClose={onClose} title={`Atur stok ${variant?.sku ?? ""}`}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Stack>
          <Text size="sm">
            Stok saat ini: <b>{variant?.stock}</b>
          </Text>
          <Controller
            control={control}
            name="quantity"
            render={({ field }) => (
              <NumberInput
                label="Perubahan (+ masuk / − keluar)"
                allowDecimal={false}
                allowNegative
                value={field.value ?? ""}
                onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
                error={errors.quantity?.message}
              />
            )}
          />
          <Textarea label="Catatan" error={errors.note?.message} {...register("note")} />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" loading={adjust.isPending}>
              Simpan
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

export function StockHistoryDrawer({
  variant,
  onClose,
}: {
  variant: AdminVariantDto | null;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const { data } = useStockMovements(variant?.id ?? null, page);
  return (
    <Drawer
      opened={variant !== null}
      onClose={onClose}
      position="right"
      size="lg"
      title={`Riwayat stok ${variant?.sku ?? ""}`}
    >
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Tanggal</Table.Th>
            <Table.Th>Perubahan</Table.Th>
            <Table.Th>Alasan</Table.Th>
            <Table.Th>Saldo</Table.Th>
            <Table.Th>Oleh</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data?.data.map((m) => (
            <Table.Tr key={m.id}>
              <Table.Td>{formatDateTime(m.createdAt)}</Table.Td>
              <Table.Td c={m.quantity < 0 ? "red" : "green"}>
                {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
              </Table.Td>
              <Table.Td>
                {REASON_LABELS[m.reason] ?? m.reason}
                {m.note ? ` — ${m.note}` : ""}
              </Table.Td>
              <Table.Td>{m.balanceAfter}</Table.Td>
              <Table.Td>{m.createdBy}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {data && data.meta.totalPages > 1 && (
        <Pagination mt="md" total={data.meta.totalPages} value={page} onChange={setPage} />
      )}
    </Drawer>
  );
}
