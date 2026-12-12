import { zodResolver } from "@hookform/resolvers/zod";
import {
  ActionIcon,
  Anchor,
  Autocomplete,
  Breadcrumbs,
  Button,
  Card,
  Container,
  Divider,
  Grid,
  Group,
  Image,
  Loader,
  NumberInput,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { IconChevronRight, IconPlus, IconTrash, IconUserPlus, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import {
  useCreateManualOrder,
  useOrderVariants,
  useShippingCost,
} from "@/presentation/hooks/orders";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { CustomerAvatar } from "@/presentation/pages/customers/CustomerAvatar";
import { CustomerPickerModal } from "@/presentation/pages/customers/CustomerPickerModal";
import type { PickedCustomer } from "@/presentation/pages/customers/pickedCustomer";
import { SegmentBadge } from "@/presentation/pages/customers/SegmentBadge";
import { knownCities, knownProvinces } from "./addressSuggestions";
import { formatCurrency } from "./format";
import { openOrderCreatedModal } from "./OrderCreatedModal";
import {
  type OrderSalesFormData,
  orderSalesSchema,
  type PAYMENT_METHODS,
} from "./orderSalesSchema";

const PAYMENT_METHOD_OPTIONS: {
  value: (typeof PAYMENT_METHODS)[number];
  label: string;
}[] = [
  { value: "cash", label: "Cash" },
  { value: "transfer", label: "Transfer" },
  { value: "debit", label: "Debit card" },
  { value: "credit", label: "Credit card" },
  { value: "qris", label: "QRIS" },
];

const emptyFormValues: OrderSalesFormData = {
  customerId: "",
  orderDate: new Date().toISOString().slice(0, 10),
  paymentMethod: "transfer",
  shippingAddress: "",
  shippingCity: "",
  shippingProvince: "",
  shippingZipCode: "",
  internalNote: "",
  items: [
    {
      variantId: "",
      variantName: "",
      sku: "",
      price: 0,
      stock: 0,
      quantity: 1,
    },
  ],
};

export function OrderSales() {
  usePageTitle("Create Order");
  const navigate = useNavigate();

  // ----- Customer (tampilan kartu; nilai form ada di field customerId) -----
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [pickerOpened, setPickerOpened] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<OrderSalesFormData>({
    resolver: zodResolver(orderSalesSchema),
    defaultValues: emptyFormValues,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  const handlePickCustomer = (picked: PickedCustomer) => {
    setCustomer(picked);
    setValue("customerId", picked.id, { shouldValidate: true });
  };

  const clearCustomer = () => {
    setCustomer(null);
    setValue("customerId", "");
  };

  // ----- Katalog varian (search server-side) -----
  const [variantSearch, setVariantSearch] = useState("");
  const [debouncedVariantSearch] = useDebouncedValue(variantSearch, 300);

  const variantsQuery = useOrderVariants(debouncedVariantSearch);
  const variants = variantsQuery.data ?? [];

  const watchedItems = watch("items");
  const subtotal = watchedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // ----- Estimasi ongkos kirim -----
  const shippingAddress = watch("shippingAddress");
  const shippingCity = watch("shippingCity");
  const shippingProvince = watch("shippingProvince");
  const shippingZipCode = watch("shippingZipCode");

  // Item yang sudah benar-benar terisi — hanya ini yang dikirim ke API.
  const validItems = watchedItems
    .filter((i) => i.variantId && i.quantity > 0)
    .map((i) => ({ sku: i.sku, quantity: i.quantity }));

  const shippingParams = {
    address: shippingAddress.trim(),
    city: shippingCity.trim(),
    province: shippingProvince.trim(),
    postalCode: shippingZipCode.trim(),
    items: validItems,
  };
  // Debounce agar penyedia ongkir tidak dipanggil tiap ketikan.
  const [debouncedShippingParams] = useDebouncedValue(shippingParams, 600);

  const canEstimate =
    Boolean(debouncedShippingParams.address) &&
    Boolean(debouncedShippingParams.city) &&
    Boolean(debouncedShippingParams.province) &&
    Boolean(debouncedShippingParams.postalCode) &&
    debouncedShippingParams.items.length > 0;

  const shippingQuery = useShippingCost(
    debouncedShippingParams.postalCode,
    debouncedShippingParams.items,
    canEstimate,
  );

  const shippingCost = shippingQuery.data?.shippingCost ?? 0;
  const total = subtotal + shippingCost;

  // ----- Handler item -----
  const addItem = () =>
    append({
      variantId: "",
      variantName: "",
      sku: "",
      price: 0,
      stock: 0,
      quantity: 1,
    });

  const singleItem = fields.length <= 1;

  // ----- Submit -----
  // Cache varian (stok) di-refresh oleh hook, baik saat sukses maupun gagal stok.
  const createMutation = useCreateManualOrder();

  const onSubmit = (data: OrderSalesFormData) => {
    const note = data.internalNote.trim();
    createMutation.mutate(
      {
        customerId: data.customerId,
        orderDate: data.orderDate,
        paymentMethod: data.paymentMethod,
        shipping: {
          address: data.shippingAddress.trim(),
          city: data.shippingCity.trim(),
          province: data.shippingProvince.trim(),
          postalCode: data.shippingZipCode.trim(),
        },
        // Omit kalau kosong — jangan kirim string kosong.
        ...(note ? { note } : {}),
        items: data.items.map((i) => ({ sku: i.sku, quantity: i.quantity })),
      },
      {
        onSuccess: (order) => {
          notify.success(order.invoiceNumber, "Order created");
          openOrderCreatedModal(order, customer?.name ?? "-");
          reset(emptyFormValues);
          setCustomer(null);
        },
        onError: (error) => {
          if (applyServerErrors(error, setError)) return;
          notify.error(errorMessage(error));
        },
      },
    );
  };

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/pos")}>
          Point of Sale
        </Anchor>
        <Text size="sm" c="dimmed">
          Create Order
        </Text>
      </Breadcrumbs>

      <PageHeader title="Create Order" subtitle="Create a new order manually" />

      <Grid gap="md">
        {/* Kolom kiri: order date, payment, item, ringkasan total */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Stack gap="md">
            <Card withBorder>
              <Group align="flex-start" gap="md" mb="md">
                <Controller
                  control={control}
                  name="orderDate"
                  render={({ field }) => (
                    <DateInput
                      label="Order date"
                      valueFormat="DD MMM YYYY"
                      w={220}
                      value={field.value || null}
                      onChange={(val) => field.onChange(val ?? "")}
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <Select
                      label="Payment method"
                      w={220}
                      allowDeselect={false}
                      data={PAYMENT_METHOD_OPTIONS}
                      value={field.value}
                      onChange={(v) => field.onChange(v)}
                      error={errors.paymentMethod?.message}
                    />
                  )}
                />
              </Group>
              <Divider mb="md" />
              <Group justify="space-between" mb="md">
                <Text fw={700} size="sm">
                  Items *
                </Text>
                <Button
                  type="button"
                  variant="light"
                  size="compact-sm"
                  leftSection={<IconPlus size={14} />}
                  onClick={addItem}
                >
                  Add item
                </Button>
              </Group>

              <Stack gap="sm">
                <Group wrap="nowrap" gap="sm" px={2}>
                  <Text flex={1} size="xs" fw={600} c="dimmed">
                    Product
                  </Text>
                  <Text w={90} ta="center" size="xs" fw={600} c="dimmed">
                    Qty
                  </Text>
                  <Text w={130} ta="right" size="xs" fw={600} c="dimmed">
                    Subtotal
                  </Text>
                  <div style={{ width: 34 }} />
                </Group>

                {fields.map((field, index) => {
                  const item = watchedItems[index];
                  const lineTotal = item ? item.price * item.quantity : 0;
                  return (
                    <Group key={field.id} align="center" wrap="nowrap" gap="sm">
                      <Controller
                        control={control}
                        name={`items.${index}.variantId`}
                        render={({ field: f }) => (
                          <Select
                            flex={1}
                            placeholder="Select product"
                            searchable
                            searchValue={variantSearch}
                            onSearchChange={setVariantSearch}
                            // Pencarian dilakukan server — matikan filter bawaan
                            // Mantine, kalau tidak hasil server ikut tersaring
                            // lagi di client dan bisa kosong.
                            filter={({ options }) => options}
                            nothingFoundMessage={
                              variantsQuery.isLoading ? "Loading…" : "No product found"
                            }
                            data={variants.map((v) => ({
                              value: v.variantId,
                              label: v.name,
                            }))}
                            value={f.value || null}
                            onChange={(value) => {
                              const picked = variants.find((v) => v.variantId === value);
                              if (!picked) return;
                              setValue(
                                `items.${index}`,
                                {
                                  variantId: picked.variantId,
                                  variantName: picked.name,
                                  sku: picked.sku,
                                  price: picked.price,
                                  stock: picked.stock,
                                  quantity: 1,
                                },
                                { shouldValidate: true },
                              );
                            }}
                            renderOption={({ option }) => {
                              const v = variants.find(
                                (candidate) => candidate.variantId === option.value,
                              );
                              if (!v) return <Text size="sm">{option.label}</Text>;
                              const outOfStock = v.stock <= 0;
                              return (
                                <Group gap="sm" wrap="nowrap" w="100%">
                                  {v.imageUrl ? (
                                    <Image
                                      src={v.imageUrl}
                                      alt={v.name}
                                      w={40}
                                      h={40}
                                      radius="sm"
                                      fit="cover"
                                    />
                                  ) : (
                                    <div
                                      style={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: "var(--mantine-radius-sm)",
                                        background: "var(--mantine-color-gray-2)",
                                      }}
                                    />
                                  )}
                                  <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
                                    <Text size="sm" fw={500} lineClamp={1}>
                                      {v.name}
                                    </Text>
                                    <Text size="xs" c={outOfStock ? "red" : "dimmed"} lineClamp={1}>
                                      {v.sku} · {outOfStock ? "Out of stock" : `Stock ${v.stock}`}
                                    </Text>
                                  </Stack>
                                  <Text size="sm" fw={600}>
                                    {formatCurrency(v.price)}
                                  </Text>
                                </Group>
                              );
                            }}
                            error={errors.items?.[index]?.variantId?.message}
                          />
                        )}
                      />
                      <Controller
                        control={control}
                        name={`items.${index}.quantity`}
                        render={({ field: f }) => (
                          <NumberInput
                            w={90}
                            min={1}
                            max={item?.stock || undefined}
                            value={f.value}
                            onChange={(val) => f.onChange(Number(val) || 1)}
                            error={errors.items?.[index]?.quantity?.message}
                          />
                        )}
                      />
                      <Text w={130} ta="right" size="sm" fw={600}>
                        {formatCurrency(lineTotal)}
                      </Text>
                      <div
                        style={{
                          width: 34,
                          display: "flex",
                          justifyContent: "center",
                        }}
                      >
                        {!singleItem && (
                          <ActionIcon
                            type="button"
                            variant="subtle"
                            color="red"
                            size="lg"
                            onClick={() => remove(index)}
                            aria-label="Remove item"
                          >
                            <IconTrash size={16} />
                          </ActionIcon>
                        )}
                      </div>
                    </Group>
                  );
                })}
                {(errors.items?.root?.message || errors.items?.message) && (
                  <Text c="red" size="sm">
                    {errors.items?.root?.message ?? errors.items?.message}
                  </Text>
                )}
              </Stack>
            </Card>

            {/* ---------- Ringkasan total ---------- */}
            <Card withBorder>
              <Stack gap="xs">
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">
                    Subtotal
                  </Text>
                  <Text size="sm">{formatCurrency(subtotal)}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">
                    Shipping (est.)
                  </Text>
                  {!canEstimate ? (
                    <Text size="sm" c="dimmed">
                      Complete the address & items
                    </Text>
                  ) : shippingQuery.isFetching ? (
                    <Loader size="xs" />
                  ) : shippingQuery.isError ? (
                    <Text c="red" size="sm">
                      {errorMessage(shippingQuery.error)}
                    </Text>
                  ) : (
                    <Text size="sm">{formatCurrency(shippingCost)}</Text>
                  )}
                </Group>
                <Divider />
                <Group justify="space-between">
                  <Text fw={700}>Total</Text>
                  <Text fw={700}>{formatCurrency(total)}</Text>
                </Group>
                <Text size="xs" c="dimmed">
                  Final shipping is recalculated when the order is created.
                </Text>
              </Stack>
            </Card>
          </Stack>
        </Grid.Col>

        {/* Kolom kanan: customer, shipping, notes */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Stack gap="md">
            {/* ---------- Customer ---------- */}
            <Card withBorder>
              <Text fw={700} size="sm" mb="md">
                Customer *
              </Text>

              {customer ? (
                <Group gap="sm" wrap="nowrap">
                  <CustomerAvatar name={customer.name} />
                  <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                    <Text size="sm" fw={500} lineClamp={1}>
                      {customer.name}
                    </Text>
                    <Group gap="xs">
                      {customer.segment && <SegmentBadge segment={customer.segment} />}
                      {customer.phone && (
                        <Text size="xs" c="dimmed">
                          {customer.phone}
                        </Text>
                      )}
                    </Group>
                  </Stack>
                  <ActionIcon type="button" variant="subtle" color="gray" onClick={clearCustomer}>
                    <IconX size={16} />
                  </ActionIcon>
                </Group>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  fullWidth
                  justify="space-between"
                  leftSection={<IconUserPlus size={16} />}
                  rightSection={<IconChevronRight size={16} />}
                  onClick={() => setPickerOpened(true)}
                >
                  Select customer
                </Button>
              )}
              {errors.customerId?.message && (
                <Text c="red" size="xs" mt="xs">
                  {errors.customerId.message}
                </Text>
              )}
            </Card>

            {/* ---------- Shipping address ---------- */}
            <Card withBorder>
              <Text fw={700} size="sm" mb="md">
                Shipping address
              </Text>
              <Stack gap="sm">
                <TextInput
                  label="Street / building / apartment *"
                  placeholder="123 Example Street, Block A"
                  {...register("shippingAddress")}
                  error={errors.shippingAddress?.message}
                />
                <Controller
                  control={control}
                  name="shippingCity"
                  render={({ field }) => (
                    <Autocomplete
                      label="City *"
                      placeholder="Jakarta"
                      data={knownCities}
                      value={field.value}
                      onChange={field.onChange}
                      error={errors.shippingCity?.message}
                    />
                  )}
                />
                <Group grow align="flex-start">
                  <Controller
                    control={control}
                    name="shippingProvince"
                    render={({ field }) => (
                      <Autocomplete
                        label="Province *"
                        placeholder="DKI Jakarta"
                        data={knownProvinces}
                        value={field.value}
                        onChange={field.onChange}
                        error={errors.shippingProvince?.message}
                      />
                    )}
                  />
                  <TextInput
                    label="Post code *"
                    placeholder="12190"
                    inputMode="numeric"
                    {...register("shippingZipCode")}
                    error={errors.shippingZipCode?.message}
                  />
                </Group>
              </Stack>
            </Card>

            {/* ---------- Notes ---------- */}
            <Textarea
              label="Internal notes (optional)"
              placeholder="Internal note for this order…"
              autosize
              minRows={3}
              {...register("internalNote")}
            />

            {/* ---------- Aksi ---------- */}
            <Stack gap="sm">
              <Button
                type="button"
                fullWidth
                size="lg"
                disabled={createMutation.isPending}
                loading={createMutation.isPending}
                onClick={handleSubmit(onSubmit)}
              >
                Create order · {formatCurrency(total)}
              </Button>
              <Button type="button" variant="default" fullWidth onClick={() => navigate("/orders")}>
                Cancel
              </Button>
            </Stack>
          </Stack>
        </Grid.Col>
      </Grid>

      <CustomerPickerModal
        opened={pickerOpened}
        onClose={() => setPickerOpened(false)}
        onSelect={handlePickCustomer}
      />
    </Container>
  );
}
