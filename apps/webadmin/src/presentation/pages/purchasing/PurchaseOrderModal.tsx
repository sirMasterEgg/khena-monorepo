import { zodResolver } from "@hookform/resolvers/zod";
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { PO_ALLOWED_TRANSITIONS } from "@/application/purchasing/purchasing.use-cases";
import { useProduct, useProducts } from "@/presentation/hooks/products";
import {
  useCancelPurchaseOrder,
  useCreatePurchaseOrder,
  useCreatePurchaseOrderDraft,
  usePromotePurchaseOrder,
  usePurchaseOrder,
  useReceivePurchaseOrder,
  useSavePurchaseOrder,
  useSuppliers,
} from "@/presentation/hooks/purchasing";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { formatCurrency } from "./format";
import {
  MIN_ITEMS_MESSAGE,
  type PurchaseOrderFormData,
  purchaseOrderSchema,
} from "./purchaseOrderSchema";

interface PurchaseOrderModalProps {
  opened: boolean;
  /** Ada → mode edit. Modal fetch detail sendiri lewat GET /purchase-orders/:id. */
  purchaseOrderId?: string;
  onClose: () => void;
}

const emptyFormValues: PurchaseOrderFormData = {
  supplierId: "",
  orderDate: new Date().toISOString().slice(0, 10),
  expectedDeliveryDate: "",
  note: "",
  products: [],
};

export function PurchaseOrderModal({ opened, purchaseOrderId, onClose }: PurchaseOrderModalProps) {
  const isEditing = Boolean(purchaseOrderId);

  const detailQuery = usePurchaseOrder(purchaseOrderId, opened);
  const detail = detailQuery.data;

  const suppliersQuery = useSuppliers({ page: 1, limit: 100 }, opened);
  const supplierOptions = (suppliersQuery.data?.data ?? []).map((s) => ({
    value: s.id,
    label: s.name,
  }));

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty },
  } = useForm<PurchaseOrderFormData>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: emptyFormValues,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "products",
  });

  useEffect(() => {
    if (!opened) return;
    if (detail) {
      reset({
        supplierId: detail.supplierId,
        orderDate: detail.orderDate,
        expectedDeliveryDate: detail.expectedDeliveryDate ?? "",
        note: detail.note ?? "",
        products: detail.products.map((p) => ({
          variantId: p.variantId,
          productName: p.productName,
          sku: p.sku,
          quantity: p.quantity,
          unitCost: p.unitCost,
        })),
      });
    } else if (!purchaseOrderId) {
      reset(emptyFormValues);
    }
  }, [opened, detail, purchaseOrderId, reset]);

  const products = watch("products");
  const total = products.reduce((sum, p) => sum + p.quantity * p.unitCost, 0);

  // ----- Picker produk 2 langkah (keputusan 2.1) -----
  const [productId, setProductId] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [debouncedProductSearch] = useDebouncedValue(productSearch, 300);

  const productsListQuery = useProducts(
    { page: 1, search: debouncedProductSearch || undefined, limit: 20 },
    opened,
  );
  const productOptions = (productsListQuery.data?.data ?? []).map((p) => ({
    value: p.id,
    label: `${p.name} (${p.baseSku})`,
  }));

  const productDetailQuery = useProduct(productId ?? undefined);
  const variantOptions = (productDetailQuery.data?.variants ?? [])
    .filter((v) => !products.some((p) => p.variantId === v.id))
    .map((v) => ({ value: v.id, label: v.sku }));

  const resetPicker = () => {
    setProductId(null);
    setVariantId(null);
    setProductSearch("");
  };

  const addItem = () => {
    const variant = productDetailQuery.data?.variants.find((v) => v.id === variantId);
    if (!variant || !productDetailQuery.data) return;
    append({
      variantId: variant.id,
      productName: productDetailQuery.data.name,
      sku: variant.sku,
      quantity: 1,
      unitCost: variant.capitalPrice,
    });
    resetPicker();
  };

  // ----- Status & mode (keputusan 2.2) -----
  const status = detail?.status;
  const isNew = !status;
  const isDraft = status === "draft";
  const { can } = usePermissions();
  // PO yang sudah ada tanpa izin ubah hanya bisa dilihat (simpan/receive/cancel memakai PATCH).
  const isReadOnly =
    status === "received" || status === "cancelled" || (isEditing && !can("purchase_order.update"));
  // Pengaman tambahan terhadap PO_ALLOWED_TRANSITIONS.
  const canPromote = status === "draft" && PO_ALLOWED_TRANSITIONS.draft.includes("ordered");
  const canReceive = status === "ordered" && PO_ALLOWED_TRANSITIONS.ordered.includes("received");
  const canCancel = status ? PO_ALLOWED_TRANSITIONS[status].includes("cancelled") : false;

  /** Submit yang menolak PO tanpa item — dipakai jalur "Mark as ordered". */
  const submitWithItems = (action: (data: PurchaseOrderFormData) => void) =>
    handleSubmit((data) => {
      if (data.products.length === 0) {
        setError("products", { message: MIN_ITEMS_MESSAGE });
        return;
      }
      action(data);
    });

  const handlers = (message: string) => ({
    onSuccess: () => {
      notify.success(message);
      onClose();
    },
    onError: (error: unknown) => notify.error(errorMessage(error)),
  });

  const createMutation = useCreatePurchaseOrder();
  // Draft boleh tanpa item — `products` di-omit kalau kosong (use case).
  const draftMutation = useCreatePurchaseOrderDraft();
  const saveMutation = useSavePurchaseOrder();
  // Promosi draft → ordered. Field form ikut dikirim dalam PATCH yang sama supaya
  // item yang baru ditambahkan langsung terhitung (kontrak bagian 16).
  const promoteMutation = usePromotePurchaseOrder();
  const receiveMutation = useReceivePurchaseOrder();
  const cancelMutation = useCancelPurchaseOrder();

  const poId = purchaseOrderId as string;
  const doCreate = (data: PurchaseOrderFormData) =>
    createMutation.mutate(data, handlers("Purchase order created"));
  const doDraft = (data: PurchaseOrderFormData) =>
    draftMutation.mutate(data, handlers("Draft saved"));
  const doPromote = (data: PurchaseOrderFormData) =>
    promoteMutation.mutate(
      { id: poId, values: data },
      handlers("Purchase order marked as ordered"),
    );
  const doReceive = () =>
    receiveMutation.mutate(poId, handlers("Purchase order received — stock increased"));
  const doCancel = () => cancelMutation.mutate(poId, handlers("Purchase order cancelled"));

  // PATCH tidak bisa mengosongkan item (server menolak `products: []`), jadi
  // penghapusan seluruh item ditolak di sini supaya tidak gagal diam-diam.
  const submitSave = handleSubmit((data) => {
    if (data.products.length === 0 && (detail?.products.length ?? 0) > 0) {
      setError("products", {
        message: "Items cannot be emptied — delete this PO or keep at least 1 item",
      });
      return;
    }
    saveMutation.mutate({ id: poId, values: data }, handlers("Purchase order updated"));
  });

  // Konfirmasi dibuka dari dalam Modal yang sedang terbuka, jadi z-index-nya harus
  // di atas z-index default Mantine Modal (200) supaya tidak tertutup overlay.
  const CONFIRM_Z_INDEX = 1000;

  const confirmPromote = (data: PurchaseOrderFormData) => {
    modals.openConfirmModal({
      title: "Mark as ordered",
      zIndex: CONFIRM_Z_INDEX,
      children: (
        <Text size="sm">
          The purchase order will be sent to the supplier and cannot be moved back to draft.
        </Text>
      ),
      labels: { confirm: "Mark as ordered", cancel: "Cancel" },
      onConfirm: () => doPromote(data),
    });
  };

  const confirmReceive = () => {
    modals.openConfirmModal({
      title: "Receive & add stock",
      zIndex: CONFIRM_Z_INDEX,
      children: (
        <Text size="sm">
          Each item's stock will be added to inventory and the status can no longer be changed.
        </Text>
      ),
      labels: { confirm: "Receive", cancel: "Cancel" },
      onConfirm: doReceive,
    });
  };

  const confirmCancelOrder = () => {
    modals.openConfirmModal({
      title: "Cancel order",
      zIndex: CONFIRM_Z_INDEX,
      children: (
        <Text size="sm">The purchase order will be cancelled and cannot be reactivated.</Text>
      ),
      labels: { confirm: "Cancel order", cancel: "Back" },
      confirmProps: { color: "red" },
      onConfirm: doCancel,
    });
  };

  const isLoadingDetail = isEditing && detailQuery.isLoading;
  const isMutating =
    createMutation.isPending ||
    draftMutation.isPending ||
    saveMutation.isPending ||
    promoteMutation.isPending ||
    receiveMutation.isPending ||
    cancelMutation.isPending;

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={detail?.invoiceNumber ?? "New purchase order"}
      centered
      size="xl"
    >
      {isLoadingDetail ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : (
        <Stack gap="md">
          {status === "received" && (
            <Alert color="green">
              This PO has been received — stock has been added to inventory.
            </Alert>
          )}
          {status === "cancelled" && (
            <Alert color="gray">This purchase order has been cancelled.</Alert>
          )}

          <Group grow align="flex-start">
            <Controller
              name="supplierId"
              control={control}
              render={({ field }) => (
                <Select
                  label="Supplier"
                  placeholder="Select supplier"
                  required
                  searchable
                  data={supplierOptions}
                  value={field.value || null}
                  onChange={(val) => field.onChange(val ?? "")}
                  error={errors.supplierId?.message}
                  disabled={isReadOnly}
                />
              )}
            />
            <TextInput
              label="Order date"
              type="date"
              required
              {...register("orderDate")}
              error={errors.orderDate?.message}
              disabled={isReadOnly}
            />
            <TextInput
              label="Expected delivery"
              type="date"
              {...register("expectedDeliveryDate")}
              error={errors.expectedDeliveryDate?.message}
              disabled={isReadOnly}
            />
          </Group>

          {!isReadOnly && (
            <Stack gap="xs">
              <Text fw={500} size="sm">
                Add item
              </Text>
              <Group align="flex-end" gap="sm">
                <Select
                  label="Product"
                  placeholder="Search products…"
                  searchable
                  w={280}
                  data={productOptions}
                  value={productId}
                  searchValue={productSearch}
                  onSearchChange={setProductSearch}
                  onChange={(val) => {
                    setProductId(val);
                    setVariantId(null);
                  }}
                />
                <Select
                  label="Variant (SKU)"
                  placeholder="Select variant"
                  w={220}
                  data={variantOptions}
                  value={variantId}
                  onChange={setVariantId}
                  disabled={!productId}
                />
                <Button type="button" variant="light" disabled={!variantId} onClick={addItem}>
                  + Add to items
                </Button>
              </Group>
            </Stack>
          )}

          <Stack gap="xs">
            <Text fw={500}>Items</Text>
            <Table verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Product / SKU</Table.Th>
                  <Table.Th style={{ width: 90 }}>Qty</Table.Th>
                  <Table.Th style={{ width: 140 }}>Unit cost</Table.Th>
                  <Table.Th style={{ width: 140 }}>Subtotal</Table.Th>
                  {!isReadOnly && <Table.Th style={{ width: 40 }} />}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {fields.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={isReadOnly ? 4 : 5}>
                      <Text c="dimmed" size="sm">
                        No items yet — add a product above.
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ) : (
                  fields.map((field, index) => {
                    const it = products[index] ?? field;
                    return (
                      <Table.Tr key={field.id}>
                        <Table.Td>
                          <Stack gap={0}>
                            <Text fw={500}>{it.productName}</Text>
                            <Text size="xs" c="dimmed">
                              {it.sku}
                            </Text>
                          </Stack>
                        </Table.Td>
                        <Table.Td>
                          <Controller
                            name={`products.${index}.quantity`}
                            control={control}
                            render={({ field: f }) => (
                              <NumberInput
                                min={1}
                                value={f.value}
                                onChange={(val) => f.onChange(typeof val === "number" ? val : 1)}
                                disabled={isReadOnly}
                              />
                            )}
                          />
                        </Table.Td>
                        <Table.Td>
                          <Controller
                            name={`products.${index}.unitCost`}
                            control={control}
                            render={({ field: f }) => (
                              <NumberInput
                                min={0}
                                thousandSeparator="."
                                decimalSeparator=","
                                prefix="Rp "
                                value={f.value}
                                onChange={(val) => f.onChange(typeof val === "number" ? val : 0)}
                                disabled={isReadOnly}
                              />
                            )}
                          />
                        </Table.Td>
                        <Table.Td>
                          <Text fw={700}>{formatCurrency(it.quantity * it.unitCost)}</Text>
                        </Table.Td>
                        {!isReadOnly && (
                          <Table.Td>
                            <ActionIcon
                              variant="subtle"
                              color="gray"
                              onClick={() => remove(index)}
                              aria-label="Remove item"
                            >
                              <IconX size={16} />
                            </ActionIcon>
                          </Table.Td>
                        )}
                      </Table.Tr>
                    );
                  })
                )}
              </Table.Tbody>
            </Table>
            {errors.products?.message && (
              <Text c="red" size="sm">
                {errors.products.message}
              </Text>
            )}
          </Stack>

          <Box
            style={{
              borderTop: "1px solid var(--mantine-color-default-border)",
            }}
            pt="sm"
          >
            <Group justify="flex-end" gap="sm">
              <Text c="dimmed">Total at cost</Text>
              <Text fw={700}>{formatCurrency(total)}</Text>
            </Group>
          </Box>

          <Textarea
            label="Notes"
            placeholder="Order note (optional)"
            autosize
            minRows={2}
            {...register("note")}
            disabled={isReadOnly}
          />

          <Group justify="flex-end" gap="sm">
            {!isReadOnly && !isNew && canCancel && (
              <Button
                type="button"
                color="red"
                variant="light"
                mr="auto"
                disabled={isMutating}
                onClick={confirmCancelOrder}
              >
                Cancel order
              </Button>
            )}

            {isReadOnly ? (
              <Button type="button" variant="default" onClick={onClose}>
                Close
              </Button>
            ) : (
              <>
                <Button type="button" variant="default" onClick={onClose}>
                  Cancel
                </Button>

                {isNew ? (
                  <>
                    <Button
                      type="button"
                      variant="default"
                      onClick={handleSubmit(doDraft)}
                      loading={draftMutation.isPending}
                      disabled={isMutating}
                    >
                      Save as draft
                    </Button>
                    <Button
                      type="button"
                      onClick={submitWithItems(doCreate)}
                      loading={createMutation.isPending}
                      disabled={isMutating}
                    >
                      Mark as ordered
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="default"
                      onClick={submitSave}
                      loading={saveMutation.isPending}
                      disabled={isMutating}
                    >
                      {isDraft ? "Save as draft" : "Save changes"}
                    </Button>
                    {isDraft ? (
                      <Button
                        type="button"
                        onClick={submitWithItems(confirmPromote)}
                        loading={promoteMutation.isPending}
                        disabled={isMutating || !canPromote}
                      >
                        Mark as ordered
                      </Button>
                    ) : (
                      <Tooltip label="Save changes first" disabled={!isDirty}>
                        <Box>
                          <Button
                            type="button"
                            onClick={confirmReceive}
                            loading={receiveMutation.isPending}
                            disabled={isMutating || isDirty || !canReceive}
                          >
                            Receive &amp; add stock
                          </Button>
                        </Box>
                      </Tooltip>
                    )}
                  </>
                )}
              </>
            )}
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
