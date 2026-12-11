import { zodResolver } from "@hookform/resolvers/zod";
import type { DiscountTarget, DiscountType } from "@khena/shared";
import {
  Box,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  Stack,
  TextInput,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { useDebouncedValue } from "@mantine/hooks";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { APPLIES_TO_LABELS, isEntityTarget } from "@/domain/discount/discount";
import { useCategories } from "@/presentation/hooks/categories";
import { useCollections } from "@/presentation/hooks/collections";
import { useCustomers } from "@/presentation/hooks/customers";
import { useDiscount, useSaveDiscount } from "@/presentation/hooks/discounts";
import { useProducts } from "@/presentation/hooks/products";
import { errorMessage } from "@/presentation/lib/error-message";
import { applyServerErrors } from "@/presentation/lib/form-errors";
import { notify } from "@/presentation/lib/notify";
import { formatCurrency } from "../customers/format";
import { type DiscountFormData, discountSchema } from "./discountSchema";

interface DiscountModalProps {
  opened: boolean;
  /** Ada → mode edit (fetch GET /discounts/:id lalu PATCH). Tidak ada → mode create (POST). */
  discountId?: string;
  onClose: () => void;
}

const TYPE_OPTIONS: { value: DiscountType; label: string }[] = [
  { value: "percentage", label: "Percentage off" },
  { value: "fixed_amount", label: "Fixed amount off" },
  { value: "free_shipping", label: "Free shipping" },
];

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

const APPLIES_TO_OPTIONS: { value: DiscountTarget; label: string }[] = Object.entries(
  APPLIES_TO_LABELS,
).map(([value, label]) => ({
  value: value as DiscountTarget,
  label,
}));

/** Cermin ambang VIP backend (`VIP_LIFETIME_VALUE`), hanya untuk teks bantuan. */
const VIP_MIN_LIFETIME_VALUE = 100_000_000;

/** Syarat sasaran yang tidak terbaca dari namanya. */
const APPLIES_TO_DESCRIPTIONS: Partial<Record<DiscountTarget, string>> = {
  vip_customer: `Customers with a lifetime value of at least ${formatCurrency(VIP_MIN_LIFETIME_VALUE)}. Online buyers must be signed in.`,
  newsletter_subscribers: "Buyers whose email is subscribed to the newsletter.",
};

const emptyFormValues: DiscountFormData = {
  code: "",
  discountType: "percentage",
  discountValue: 0,
  appliesToType: "all_products",
  appliesToId: "",
  startDate: "",
  endDate: "",
  usageLimit: undefined,
  status: "active",
};

export function DiscountModal({ opened, discountId, onClose }: DiscountModalProps) {
  const isEditing = Boolean(discountId);

  const detailQuery = useDiscount(discountId, opened);
  const initial = detailQuery.data;

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<DiscountFormData>({
    resolver: zodResolver(discountSchema),
    defaultValues: emptyFormValues,
  });

  useEffect(() => {
    if (!opened) return;
    if (initial) {
      reset({
        code: initial.code,
        discountType: initial.discountType,
        discountValue: initial.discountValue,
        appliesToType: initial.appliesToType,
        appliesToId: initial.appliesToId ?? "",
        startDate: initial.startDate.slice(0, 10),
        endDate: initial.endDate.slice(0, 10),
        usageLimit: initial.usageLimit ?? undefined,
        status: initial.status === "inactive" ? "inactive" : "active",
      });
    } else if (!discountId) {
      reset(emptyFormValues);
    }
  }, [opened, initial, discountId, reset]);

  const discountType = watch("discountType");
  const appliesToType = watch("appliesToType");
  const isEntity = isEntityTarget(appliesToType);

  // ----- Picker target (appliesToId) — hanya untuk tipe entitas -----
  const [targetSearch, setTargetSearch] = useState("");
  const [debouncedTargetSearch] = useDebouncedValue(targetSearch, 300);

  const targetQuery = {
    page: 1,
    search: debouncedTargetSearch || undefined,
    limit: 20,
  };
  const collectionsQuery = useCollections(targetQuery, opened && appliesToType === "collection");
  const productsQuery = useProducts(targetQuery, opened && appliesToType === "product");
  const categoriesQuery = useCategories(targetQuery, opened && appliesToType === "category");
  const customersQuery = useCustomers(targetQuery, opened && appliesToType === "customer");

  const targetOptions = useMemo(() => {
    let base: { value: string; label: string }[];
    switch (appliesToType) {
      case "collection":
        base = (collectionsQuery.data?.data ?? []).map((c) => ({
          value: c.id,
          label: c.name,
        }));
        break;
      case "product":
        base = (productsQuery.data?.data ?? []).map((p) => ({
          value: p.id,
          label: p.name,
        }));
        break;
      case "category":
        base = (categoriesQuery.data?.data ?? []).map((c) => ({
          value: c.id,
          label: c.name,
        }));
        break;
      case "customer":
        base = (customersQuery.data?.data ?? []).map((c) => ({
          value: c.id,
          label: c.name,
        }));
        break;
      default:
        base = [];
    }
    // Nilai tersimpan mungkin tidak ada di 20 hasil pertama — sisipkan dari detail.
    if (
      initial?.appliesToId &&
      initial.appliesToType === appliesToType &&
      !base.some((o) => o.value === initial.appliesToId)
    ) {
      base = [
        {
          value: initial.appliesToId,
          label: initial.targetName ?? "(target not found)",
        },
        ...base,
      ];
    }
    return base;
  }, [
    appliesToType,
    collectionsQuery.data,
    productsQuery.data,
    categoriesQuery.data,
    customersQuery.data,
    initial,
  ]);

  const mutation = useSaveDiscount();

  const onSubmit = (data: DiscountFormData) => {
    mutation.mutate(
      { id: discountId, values: data },
      {
        onSuccess: () => {
          notify.success(isEditing ? "Discount updated" : "Discount created");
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
      title={isEditing ? "Edit Discount" : "New Discount"}
      centered
    >
      {isLoadingDetail ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Stack gap="md">
            {/* Field kode dibungkus kotak highlight supaya menonjol. */}
            <Box
              p="md"
              style={{
                background: "var(--mantine-color-blue-light)",
                border: "1px solid var(--mantine-color-blue-light-hover)",
                borderRadius: "var(--mantine-radius-md)",
              }}
            >
              <Controller
                name="code"
                control={control}
                render={({ field }) => (
                  <TextInput
                    label="Discount code"
                    required
                    placeholder="e.g. WELCOME10"
                    description="Customers enter this code at checkout. Uppercase, no spaces."
                    value={field.value}
                    onChange={(e) =>
                      field.onChange(e.currentTarget.value.toUpperCase().replace(/\s+/g, ""))
                    }
                    error={errors.code?.message}
                    styles={{ input: { fontFamily: "monospace" } }}
                  />
                )}
              />
            </Box>

            <Group grow align="flex-start">
              <Controller
                name="discountType"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Type"
                    data={TYPE_OPTIONS}
                    value={field.value}
                    onChange={(val) => field.onChange((val as DiscountType) ?? "percentage")}
                    allowDeselect={false}
                  />
                )}
              />
              {discountType === "free_shipping" ? (
                <TextInput label="Value" value="Free shipping" disabled />
              ) : (
                <Controller
                  name="discountValue"
                  control={control}
                  render={({ field }) => (
                    <NumberInput
                      label={discountType === "percentage" ? "Value (%)" : "Value (Rp)"}
                      placeholder={discountType === "percentage" ? "10" : "50000"}
                      min={0}
                      value={field.value}
                      onChange={(val) => field.onChange(typeof val === "number" ? val : 0)}
                      error={errors.discountValue?.message}
                    />
                  )}
                />
              )}
            </Group>

            <Controller
              name="appliesToType"
              control={control}
              render={({ field }) => (
                <Select
                  label="Applies to"
                  description={APPLIES_TO_DESCRIPTIONS[field.value]}
                  data={APPLIES_TO_OPTIONS}
                  value={field.value}
                  onChange={(val) => {
                    field.onChange((val as DiscountTarget) ?? "all_products");
                    setValue("appliesToId", "");
                    setTargetSearch("");
                  }}
                  allowDeselect={false}
                />
              )}
            />

            {isEntity && (
              <Controller
                name="appliesToId"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Target"
                    placeholder="Search target…"
                    required
                    searchable
                    data={targetOptions}
                    value={field.value || null}
                    searchValue={targetSearch}
                    onSearchChange={setTargetSearch}
                    onChange={(val) => field.onChange(val ?? "")}
                    error={errors.appliesToId?.message}
                  />
                )}
              />
            )}

            <Group grow align="flex-start">
              <Controller
                name="startDate"
                control={control}
                render={({ field }) => (
                  <DateInput
                    label="Start date"
                    placeholder="Pick start date"
                    valueFormat="DD MMM YYYY"
                    required
                    value={field.value || null}
                    onChange={(val) => field.onChange(val ?? "")}
                    error={errors.startDate?.message}
                  />
                )}
              />
              <Controller
                name="endDate"
                control={control}
                render={({ field }) => (
                  <DateInput
                    label="End date"
                    placeholder="Pick end date"
                    valueFormat="DD MMM YYYY"
                    required
                    value={field.value || null}
                    onChange={(val) => field.onChange(val ?? "")}
                    error={errors.endDate?.message}
                  />
                )}
              />
            </Group>

            <Group grow align="flex-start">
              <Controller
                name="usageLimit"
                control={control}
                render={({ field }) => (
                  <NumberInput
                    label="Usage limit"
                    description="Leave empty for no limit"
                    inputWrapperOrder={["label", "input", "description"]}
                    placeholder="No limit"
                    min={1}
                    value={field.value ?? ""}
                    onChange={(val) => field.onChange(typeof val === "number" ? val : undefined)}
                    error={errors.usageLimit?.message}
                  />
                )}
              />
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Status"
                    data={STATUS_OPTIONS}
                    value={field.value}
                    onChange={(val) => field.onChange((val as "active" | "inactive") ?? "active")}
                    allowDeselect={false}
                  />
                )}
              />
            </Group>

            <Group justify="flex-end" gap="sm">
              <Button type="button" variant="default" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={mutation.isPending} disabled={mutation.isPending}>
                {isEditing ? "Save changes" : "Create discount"}
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
