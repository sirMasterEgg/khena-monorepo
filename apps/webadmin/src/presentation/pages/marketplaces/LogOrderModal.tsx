import { zodResolver } from "@hookform/resolvers/zod";
import type { VariantSearchItemDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Group,
  Modal,
  NumberInput,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import {
  useLogMarketplaceOrder,
  useMarketplaceVariants,
} from "@/presentation/hooks/order-channels";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { formatCurrency as formatIDR } from "@/presentation/pages/customers/format";
import { type LogOrderFormData, logOrderSchema } from "./logOrderSchema";
import { CHANNEL_META, MARKETPLACE_CHANNELS } from "./marketplaceChannels";

interface LogOrderModalProps {
  opened: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

const CHANNEL_OPTIONS = MARKETPLACE_CHANNELS.map((ch) => ({
  value: ch,
  label: CHANNEL_META[ch].label,
}));

const emptyFormValues: LogOrderFormData = {
  marketplace: "tokopedia",
  date: "",
  orderId: "",
  buyerName: "",
  items: [],
};

export function LogOrderModal({ opened, onClose, onSuccess }: LogOrderModalProps) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<LogOrderFormData>({
    resolver: zodResolver(logOrderSchema),
    defaultValues: emptyFormValues,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const items = watch("items");

  // ----- Picker SKU -----
  // Simpan OBJEK varian yang dipilih (bukan cuma SKU-nya) saat itu juga —
  // Mantine Select menulis ulang search box dengan label opsi setelah
  // dipilih, yang lewat onSearchChange balik mengganti debouncedSkuSearch
  // dan MEMBUAT ULANG query dengan sku=<label lengkap> (bukan SKU asli).
  // Query itu tidak match apa pun sehingga variantsQuery.data jadi kosong.
  // Kalau addItem() mencari ulang ke variantsQuery.data saat itu (bukan
  // saat dipilih), pencarian selalu gagal dan tombol "Add item" diam-diam
  // tidak melakukan apa-apa. Simpan objeknya di sini supaya imun dari efek
  // samping itu.
  const [selectedVariant, setSelectedVariant] = useState<VariantSearchItemDto | null>(null);
  const [skuSearch, setSkuSearch] = useState("");
  const [debouncedSkuSearch] = useDebouncedValue(skuSearch, 300);

  // Pencarian varian memakai endpoint katalog POS (nama atau SKU, maks 20 hasil).
  const variantsQuery = useMarketplaceVariants(debouncedSkuSearch);
  const variantOptions = (variantsQuery.data ?? [])
    .filter((v) => !items.some((it) => it.variantSku === v.sku))
    .map((v) => ({ value: v.sku, label: `${v.sku} — ${v.name}` }));

  const resetPicker = () => {
    setSelectedVariant(null);
    setSkuSearch("");
  };

  const mutation = useLogMarketplaceOrder();
  const resetMutation = mutation.reset;

  // Reset saat modal DIBUKA, bukan setelah animasi tutup: kalau modal dibuka lagi sebelum animasi
  // selesai, event "exit selesai" tidak pernah terpanggil dan item order sebelumnya tertinggal.
  // Reset saat buka juga menjaga isi modal tidak berkedip kosong selagi menutup.
  useEffect(() => {
    if (!opened) return;
    reset(emptyFormValues);
    setSelectedVariant(null);
    setSkuSearch("");
    resetMutation();
  }, [opened, reset, resetMutation]);

  const addItem = () => {
    if (!selectedVariant) return;
    append({
      variantSku: selectedVariant.sku,
      productName: selectedVariant.name,
      quantity: 1,
      revenue: 0,
    });
    resetPicker();
  };

  const total = items.reduce((sum, i) => sum + i.revenue, 0);

  const onSubmit = (data: LogOrderFormData) =>
    mutation.mutate(
      {
        marketplace: data.marketplace,
        date: data.date,
        orderId: data.orderId.trim(),
        buyerName: data.buyerName.trim(),
        // productName hanya untuk tampilan — JANGAN ikut dikirim.
        items: data.items.map((i) => ({
          variantSku: i.variantSku,
          quantity: i.quantity,
          revenue: i.revenue,
        })),
      },
      {
        onSuccess: () => {
          notify.success("Marketplace order logged");
          onSuccess?.();
          onClose();
        },
        onError: (err) => {
          // 422 → taruh error di field yang tepat; selain itu toast.
          if (applyServerErrors(err, setError)) return;
          notify.error(errorMessage(err));
        },
      },
    );

  return (
    <Modal opened={opened} onClose={onClose} title="Log marketplace order" centered size="lg">
      <form onSubmit={handleSubmit(onSubmit)}>
        <Stack gap="md">
          <Group grow align="flex-start">
            <Controller
              name="marketplace"
              control={control}
              render={({ field }) => (
                <Select
                  label="Marketplace"
                  data={CHANNEL_OPTIONS}
                  value={field.value}
                  onChange={(val) => field.onChange(val ?? "tokopedia")}
                  allowDeselect={false}
                  error={errors.marketplace?.message}
                />
              )}
            />
            <Controller
              name="date"
              control={control}
              render={({ field }) => (
                <DateInput
                  label="Date"
                  placeholder="Pick a date"
                  valueFormat="DD MMM YYYY"
                  required
                  value={field.value || null}
                  onChange={(val) => field.onChange(val ?? "")}
                  error={errors.date?.message}
                />
              )}
            />
          </Group>

          <Group grow align="flex-start">
            <TextInput
              label="Order ID"
              placeholder="SHP-2026-0001"
              required
              {...register("orderId")}
              error={errors.orderId?.message}
            />
            <TextInput
              label="Buyer name"
              required
              {...register("buyerName")}
              error={errors.buyerName?.message}
            />
          </Group>

          <Stack gap="xs">
            <Text fw={500} size="sm">
              Add item
            </Text>
            <Group align="flex-end" gap="sm">
              <Select
                label="SKU"
                placeholder="Search SKU…"
                searchable
                flex={1}
                data={variantOptions}
                value={selectedVariant?.sku ?? null}
                searchValue={skuSearch}
                onSearchChange={setSkuSearch}
                onChange={(val) => {
                  const variant = (variantsQuery.data ?? []).find((v) => v.sku === val);
                  setSelectedVariant(variant ?? null);
                }}
              />
              <Button
                type="button"
                variant="light"
                leftSection={<IconPlus size={16} />}
                disabled={!selectedVariant}
                onClick={addItem}
              >
                Add item
              </Button>
            </Group>
          </Stack>

          <Stack gap="xs">
            <Table verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>SKU / Product</Table.Th>
                  <Table.Th style={{ width: 90 }}>Qty</Table.Th>
                  <Table.Th style={{ width: 160 }}>Revenue</Table.Th>
                  <Table.Th style={{ width: 40 }} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {fields.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={4}>
                      <Text c="dimmed" size="sm">
                        No items yet — add a SKU above.
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ) : (
                  fields.map((field, index) => (
                    <Table.Tr key={field.id}>
                      <Table.Td>
                        <Stack gap={0}>
                          <Text size="sm" ff="monospace">
                            {field.variantSku}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {field.productName}
                          </Text>
                        </Stack>
                      </Table.Td>
                      <Table.Td>
                        <Controller
                          name={`items.${index}.quantity`}
                          control={control}
                          render={({ field: f }) => (
                            <NumberInput
                              min={1}
                              allowDecimal={false}
                              value={f.value}
                              onChange={(val) => f.onChange(typeof val === "number" ? val : 1)}
                            />
                          )}
                        />
                      </Table.Td>
                      <Table.Td>
                        <Controller
                          name={`items.${index}.revenue`}
                          control={control}
                          render={({ field: f }) => (
                            <NumberInput
                              min={0}
                              allowDecimal={false}
                              thousandSeparator="."
                              decimalSeparator=","
                              description="Total for this item, not unit price"
                              value={f.value}
                              onChange={(val) => f.onChange(typeof val === "number" ? val : 0)}
                              error={errors.items?.[index]?.revenue?.message}
                            />
                          )}
                        />
                      </Table.Td>
                      <Table.Td>
                        <ActionIcon
                          type="button"
                          variant="subtle"
                          color="red"
                          onClick={() => remove(index)}
                          aria-label="Remove item"
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Table.Td>
                    </Table.Tr>
                  ))
                )}
              </Table.Tbody>
            </Table>
            {errors.items?.message && (
              <Text c="red" size="sm">
                {errors.items.message}
              </Text>
            )}
          </Stack>

          <Group justify="flex-end" gap="sm">
            <Text c="dimmed">Total</Text>
            <Text fw={700}>{formatIDR(total)}</Text>
          </Group>

          <Group justify="flex-end" gap="sm">
            <Button type="button" variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
              Log order
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
