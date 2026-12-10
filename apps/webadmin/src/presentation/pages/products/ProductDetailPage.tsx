import { zodResolver } from "@hookform/resolvers/zod";
import type { AdminProductDetailDto, AdminVariantDto } from "@khena/shared";
import { ActionIcon, Button, Card, Group, Loader, Stack, Table, Tabs, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconHistory, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { can } from "../../../domain/access/permission";
import { StatusBadge } from "../../components/LegacyStatusBadge";
import { PageHeader } from "../../components/PageHeader";
import { IfCan } from "../../components/RequirePermission";
import {
  useDeleteProduct,
  useDeleteVariant,
  useProduct,
  useUpdateProduct,
} from "../../hooks/products";
import { applyServerErrors } from "../../lib/form-errors";
import { formatActor, formatDateTime, formatRupiah } from "../../lib/format";
import { notifyError, notifySuccess } from "../../lib/notify";
import { useSession } from "../../stores/session.store";
import { ImagesTab } from "./ImagesTab";
import { ProductInfoFields } from "./ProductInfoFields";
import { type InfoValues, infoSchema } from "./product-schema";
import { StockAdjustModal, StockHistoryDrawer, VariantFormModal } from "./VariantModals";

function toInfoValues(product: AdminProductDetailDto): InfoValues {
  return {
    categoryId: product.category.id,
    name: product.name,
    slug: product.slug,
    baseSku: product.baseSku,
    description: product.description,
    materials: product.materials ?? "",
    status: product.status,
    weightGrams: product.weightGrams,
    lengthCm: product.lengthCm,
    widthCm: product.widthCm,
    heightCm: product.heightCm,
    minStockAlert: product.minStockAlert,
  };
}

function InfoTab({ product }: { product: AdminProductDetailDto }) {
  const update = useUpdateProduct();
  const permissions = useSession((state) => state.me?.permissions ?? []);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<InfoValues>({
    resolver: zodResolver(infoSchema),
    defaultValues: toInfoValues(product),
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: sinkron saat data server berubah
  useEffect(() => reset(toInfoValues(product)), [product.updatedAt, reset]);

  async function onSubmit(values: InfoValues) {
    try {
      await update.mutateAsync({
        id: product.id,
        input: { ...values, slug: values.slug || undefined, materials: values.materials || null },
      });
      notifySuccess("Produk disimpan");
    } catch (error) {
      if (!applyServerErrors(error, setError)) notifyError(error);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <fieldset disabled={!can(permissions, "product.update")} style={{ border: 0, padding: 0 }}>
        <ProductInfoFields
          control={control}
          register={register}
          errors={errors}
          nameValue={watch("name")}
          baseSkuLocked={product.variants.length > 0}
        />
      </fieldset>
      <IfCan code="product.update">
        <Button type="submit" mt="md" loading={update.isPending}>
          Simpan
        </Button>
      </IfCan>
    </form>
  );
}

function VariantsTab({ product }: { product: AdminProductDetailDto }) {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  const remove = useDeleteVariant();
  const [formVariant, setFormVariant] = useState<AdminVariantDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [stockVariant, setStockVariant] = useState<AdminVariantDto | null>(null);
  const [historyVariant, setHistoryVariant] = useState<AdminVariantDto | null>(null);

  function confirmDelete(variant: AdminVariantDto) {
    modals.openConfirmModal({
      title: "Hapus varian",
      children: <Text size="sm">Hapus varian {variant.sku}?</Text>,
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(variant.id);
          notifySuccess("Varian dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <Stack>
      <IfCan code="product.update">
        <Group justify="flex-end">
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setFormVariant(null);
              setFormOpen(true);
            }}
          >
            Tambah varian
          </Button>
        </Group>
      </IfCan>
      <Table withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>SKU</Table.Th>
            <Table.Th>Warna</Table.Th>
            <Table.Th>Harga</Table.Th>
            <Table.Th>Harga coret</Table.Th>
            <Table.Th>Tampilan</Table.Th>
            <Table.Th>Stok</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {product.variants.map((variant) => (
            <Table.Tr key={variant.id}>
              <Table.Td>{variant.sku}</Table.Td>
              <Table.Td>{variant.color?.name ?? "-"}</Table.Td>
              <Table.Td>{formatRupiah(variant.price)}</Table.Td>
              <Table.Td>
                {variant.compareAtPrice === null ? "-" : formatRupiah(variant.compareAtPrice)}
              </Table.Td>
              <Table.Td>
                <StatusBadge value={variant.visibility} />
              </Table.Td>
              <Table.Td c={variant.stock === 0 ? "red" : undefined}>{variant.stock}</Table.Td>
              <Table.Td>
                <Group gap={4} justify="flex-end">
                  {can(permissions, "stock.create") && (
                    <Button
                      size="compact-xs"
                      variant="light"
                      onClick={() => setStockVariant(variant)}
                    >
                      Atur stok
                    </Button>
                  )}
                  {can(permissions, "stock.read") && (
                    <ActionIcon
                      variant="subtle"
                      aria-label={`Riwayat ${variant.sku}`}
                      onClick={() => setHistoryVariant(variant)}
                    >
                      <IconHistory size={16} />
                    </ActionIcon>
                  )}
                  {can(permissions, "product.update") && (
                    <>
                      <ActionIcon
                        variant="subtle"
                        aria-label={`Ubah ${variant.sku}`}
                        onClick={() => {
                          setFormVariant(variant);
                          setFormOpen(true);
                        }}
                      >
                        <IconPencil size={16} />
                      </ActionIcon>
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        aria-label={`Hapus ${variant.sku}`}
                        onClick={() => confirmDelete(variant)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    </>
                  )}
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <VariantFormModal
        opened={formOpen}
        productId={product.id}
        baseSku={product.baseSku}
        variant={formVariant}
        onClose={() => setFormOpen(false)}
      />
      <StockAdjustModal variant={stockVariant} onClose={() => setStockVariant(null)} />
      <StockHistoryDrawer variant={historyVariant} onClose={() => setHistoryVariant(null)} />
    </Stack>
  );
}

export function ProductDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const me = useSession((state) => state.me);
  const { data: product, isLoading, error } = useProduct(id);
  const remove = useDeleteProduct();

  function confirmDelete() {
    modals.openConfirmModal({
      title: "Hapus produk",
      children: <Text size="sm">Hapus produk "{product?.name}" beserta semua variannya?</Text>,
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(id);
          notifySuccess("Produk dihapus");
          navigate("/products");
        } catch (e) {
          notifyError(e);
        }
      },
    });
  }

  if (isLoading) return <Loader />;
  if (error || !product) return <Text c="red">Produk tidak ditemukan.</Text>;

  return (
    <>
      <PageHeader
        title={product.name}
        actions={
          <>
            <StatusBadge value={product.status} />
            <IfCan code="product.delete">
              <Button color="red" variant="light" onClick={confirmDelete}>
                Hapus produk
              </Button>
            </IfCan>
          </>
        }
      />
      <Tabs defaultValue="info" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="info">Info</Tabs.Tab>
          <Tabs.Tab value="variants">Varian</Tabs.Tab>
          <Tabs.Tab value="images">Gambar</Tabs.Tab>
          <Tabs.Tab value="audit">Audit</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="info">
          <InfoTab product={product} />
        </Tabs.Panel>
        <Tabs.Panel value="variants">
          <VariantsTab product={product} />
        </Tabs.Panel>
        <Tabs.Panel value="images">
          <ImagesTab product={product} />
        </Tabs.Panel>
        <Tabs.Panel value="audit">
          <Card withBorder>
            <Text>
              Dibuat: {formatDateTime(product.createdAt)} oleh{" "}
              {formatActor(product.createdBy, me?.id)}
            </Text>
            <Text>
              Diubah: {formatDateTime(product.updatedAt)} oleh{" "}
              {formatActor(product.updatedBy, me?.id)}
            </Text>
          </Card>
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
