import { zodResolver } from "@hookform/resolvers/zod";
import type { AdminProductDetailDto, MediaFileDto } from "@khena/shared";
import {
  Anchor,
  AspectRatio,
  Button,
  Card,
  Center,
  Checkbox,
  Container,
  Grid,
  Group,
  Image,
  Loader,
  NumberInput,
  Paper,
  Select,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconTrash,
  IconUpload,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { Controller, type FieldErrors, type Path, useFieldArray, useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { getMediaDownloadUrl } from "@/application/media/media.use-cases";
import { isAppError } from "@/application/shared/app-error";
import { container } from "@/container";
import { gramsToKg } from "@/domain/catalog/weight";
import { MediaPickerModal } from "@/presentation/components/media/MediaPickerModal";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { useCategories } from "@/presentation/hooks/categories";
import { useColors } from "@/presentation/hooks/colors";
import {
  useCareInstructions,
  useCreateProduct,
  useProduct,
  useUpdateProduct,
} from "@/presentation/hooks/products";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { STATUS_OPTIONS, VISIBILITY_OPTIONS } from "@/presentation/lib/constants";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { revealFirstError } from "@/presentation/lib/reveal-error";
import { formatCurrency } from "./format";
import { type ProductFormData, productSchema } from "./productSchema";

// Order of the editor tabs, used by the Previous/Next footer navigation.
const TAB_ORDER = ["general", "materials", "dimension", "media"];

/** Tab tempat tiap field ditampilkan, supaya error saat simpan tidak tersembunyi di tab lain. */
const FIELD_TAB: Record<keyof ProductFormData, string> = {
  productName: "general",
  baseSku: "general",
  categoryId: "general",
  status: "general",
  description: "general",
  lowStockAlert: "general",
  variant: "general",
  materialInformation: "materials",
  careInstructionIds: "materials",
  productDimension: "dimension",
  boxDimension: "dimension",
  media: "media",
};

/** Tab pertama (urutan tampil) yang memuat salah satu field error. */
function firstErrorTab(fields: string[]): string | undefined {
  const tabs = Object.entries(FIELD_TAB)
    .filter(([field]) => fields.includes(field))
    .map(([, tab]) => tab);
  return TAB_ORDER.find((tab) => tabs.includes(tab));
}

// Opsi dropdown butuh SEMUA data, bukan 10 pertama (default limit API).
const OPTIONS_LIMIT = 100;

const createEmptyVariant = () => ({
  id: undefined as string | undefined,
  colorId: "",
  sku: "",
  visibility: "visible" as const,
  price: 0,
  capitalPrice: 0,
  discountPercent: 0,
  comparePrice: 0,
  marketplacePrice: 0,
  initialStock: 0,
  images: [] as string[],
});

const emptyDimension = { image: "" } as ProductFormData["productDimension"];

/**
 * Ambil bagian SETELAH prefix base sku dari sebuah sku varian.
 * "KURSI001-1" dgn base "KURSI001" → "1"; sku yang tidak diawali base
 * dikembalikan utuh (dianggap murni suffix). Dipakai supaya pergantian
 * baseSku me-REPLACE prefix lama, bukan menumpuknya
 * (KURSI002-KURSI001-1 ← bug yang dihindari).
 */
function variantSkuSuffix(sku: string, base: string): string {
  if (!sku) return "";
  if (base && sku.startsWith(`${base}-`)) return sku.slice(base.length + 1);
  if (base && sku.startsWith(base)) return sku.slice(base.length).replace(/^-/, "");
  return sku;
}

/** Ke mana hasil pilihan MediaPickerModal ditulis di form. */
type PickerTarget =
  | { kind: "media" }
  | { kind: "productDimension" }
  | { kind: "boxDimension" }
  | { kind: "variant"; index: number };

/** Nama field backend (path error 422) → nama field form lama. */
const SERVER_FIELD_TO_FORM: Record<string, string> = {
  name: "productName",
  materials: "materialInformation",
  minStockAlert: "lowStockAlert",
  mediaIds: "media",
  variants: "variant",
  imageMediaIds: "images",
  widthCm: "width",
  depthCm: "depth",
  heightCm: "height",
  weightGrams: "weight",
  mediaId: "image",
};

/** "/variants/0/sku" → "variant.0.sku", "/productDimension/widthCm" → "productDimension.width". */
function toFormFieldPath(path: string): string {
  return path
    .replace(/^\//, "")
    .split("/")
    .map((part) => SERVER_FIELD_TO_FORM[part] ?? part)
    .join(".");
}

/** Mapping response GET /admin/products/:id → nilai form. */
function toFormValues(detail: AdminProductDetailDto): ProductFormData {
  // Gambar varian datang sebagai daftar datar `images` (bukan per varian); hanya yang berasal
  // dari media library (mediaId terisi) bisa dikirim balik sebagai uuid.
  const imagesOf = (variantId: string) =>
    detail.images
      .filter((image) => image.variantId === variantId && image.mediaId !== null)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((image) => image.mediaId ?? "");
  return {
    productName: detail.name,
    baseSku: detail.baseSku,
    categoryId: detail.category.id,
    status: detail.status,
    description: detail.description,
    lowStockAlert: detail.minStockAlert,
    materialInformation: detail.materials ?? "",
    careInstructionIds: detail.careInstructions.map((c) => c.id),
    productDimension: {
      width: detail.widthCm ?? 0,
      depth: detail.depthCm ?? 0,
      height: detail.heightCm ?? 0,
      weight: gramsToKg(detail.weightGrams),
      image: detail.productDimensionMedia?.id ?? "",
    },
    boxDimension: {
      width: detail.boxDimension.widthCm ?? 0,
      depth: detail.boxDimension.depthCm ?? 0,
      height: detail.boxDimension.heightCm ?? 0,
      weight: gramsToKg(detail.boxDimension.weightGrams ?? 0),
      image: detail.boxDimension.media?.id ?? "",
    },
    media: detail.media.map((f) => f.id),
    variant: detail.variants.map((v) => ({
      id: v.id,
      colorId: v.color?.id ?? "",
      sku: v.sku,
      visibility: v.visibility,
      price: v.price,
      capitalPrice: v.capitalPrice,
      discountPercent: v.discountPercent ?? 0,
      comparePrice: 0, // UI-only; tampilannya dihitung saat render
      marketplacePrice: v.marketplacePrice ?? undefined,
      // Stok awal hanya berlaku untuk varian baru; backend mengabaikannya untuk varian lama.
      initialStock: 0,
      images: imagesOf(v.id),
    })),
  };
}

/** Semua media di response detail → map id→URL untuk preview. */
function collectPreviewUrls(detail: AdminProductDetailDto): Record<string, string> {
  const map: Record<string, string> = {};
  for (const file of detail.media) map[file.id] = file.url;
  if (detail.productDimensionMedia) {
    map[detail.productDimensionMedia.id] = detail.productDimensionMedia.url;
  }
  if (detail.boxDimension.media) map[detail.boxDimension.media.id] = detail.boxDimension.media.url;
  for (const image of detail.images) {
    if (image.mediaId) map[image.mediaId] = image.url;
  }
  return map;
}

export function ProductEditor() {
  usePageTitle("Product");
  const navigate = useNavigate();
  const { id } = useParams();
  const isNew = !id;

  const [activeTab, setActiveTab] = useState<string | null>("general");
  const currentTabIndex = TAB_ORDER.indexOf(activeTab ?? "general");
  const goToPrevTab = () => setActiveTab(TAB_ORDER[currentTabIndex - 1] ?? "general");
  const goToNextTab = () => setActiveTab(TAB_ORDER[currentTabIndex + 1] ?? "media");

  // Form menyimpan uuid media; URL preview-nya disimpan di map ini. Id yang tidak ada di map
  // jatuh ke URL unduh dari use case media.
  const [previewById, setPreviewById] = useState<Record<string, string>>({});
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  const previewUrl = (mediaId: string) =>
    previewById[mediaId] ?? getMediaDownloadUrl(container.media, mediaId);

  // Mode EDIT: load detail lalu prefill form lewat reset() di effect bawah.
  const productQuery = useProduct(id);

  const {
    control,
    handleSubmit,
    register,
    watch,
    setValue,
    setError,
    reset,
    getValues,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    // Fokus diatur `revealErrors`: bawaan RHF tidak bisa menjangkau field di tab tersembunyi.
    shouldFocusError: false,
    defaultValues: {
      productName: "",
      baseSku: "",
      categoryId: "",
      status: "draft",
      description: "",
      lowStockAlert: 5,
      materialInformation: "",
      careInstructionIds: [],
      productDimension: emptyDimension,
      boxDimension: emptyDimension,
      media: [],
      // Start with one empty variant so the user can fill it in
      // without having to click "Add Variant" first.
      variant: [createEmptyVariant()],
    },
  });

  const {
    fields: variantFields,
    append: appendVariant,
    remove: removeVariant,
  } = useFieldArray({
    control,
    name: "variant",
  });

  // Prefill saat data detail datang (mode edit). Objek File dari response
  // dimasukkan ke map preview supaya <Image> punya URL siap pakai.
  const productDetail = productQuery.data;
  useEffect(() => {
    if (!productDetail) return;
    reset(toFormValues(productDetail));
    setPreviewById((prev) => ({ ...prev, ...collectPreviewUrls(productDetail) }));
  }, [productDetail, reset]);

  // Compare price & profit dihitung langsung dari nilai yang di-watch saat
  // render (bukan setValue di effect) — selalu sinkron dengan ketikan user.
  const variants = watch("variant");

  // Prefix tetap SKU varian. Aturan API: sku varian HARUS diawali baseSku —
  // prefix (termasuk "-" pemisah) dikunci di UI sebagai leftSection sehingga
  // tidak mungkin terhapus; user hanya mengetik bagian setelahnya.
  const baseSku = watch("baseSku");
  const skuPrefix = baseSku ? `${baseSku}-` : "";

  /**
   * Dipanggil dari onChange input Base SKU (create maupun edit): prefix lama
   * tiap sku varian di-REPLACE dengan yang baru — suffix diambil relatif
   * terhadap base sebelumnya supaya tidak menumpuk (bukan
   * KURSI002-KURSI001-1). Sinkron dalam satu event, jadi tidak ada frame
   * "kedip" seperti kalau lewat useEffect.
   */
  const handleBaseSkuChange = (newBase: string) => {
    const prevBase = getValues("baseSku");
    setValue("baseSku", newBase, { shouldDirty: true });
    getValues("variant").forEach((variant, idx) => {
      const suffix = variantSkuSuffix(variant.sku, prevBase);
      // Suffix kosong dibiarkan kosong — sku tidak diisi prefix menggantung.
      const nextSku = suffix ? (newBase ? `${newBase}-${suffix}` : suffix) : "";
      if (nextSku !== variant.sku) {
        setValue(`variant.${idx}.sku`, nextSku);
      }
    });
  };

  const media = watch("media");
  const productDimensionImage = watch("productDimension.image");
  const boxDimensionImage = watch("boxDimension.image");

  // ------ Opsi dropdown dari API ------
  const categoriesQuery = useCategories({ page: 1, limit: OPTIONS_LIMIT });
  const colorsQuery = useColors({ page: 1, limit: OPTIONS_LIMIT });
  const careInstructionsQuery = useCareInstructions();

  const categoryOptions = (categoriesQuery.data?.data ?? []).map((c) => ({
    value: c.id,
    label: c.name,
  }));
  // Label "Warna - Finish"; color tanpa finish tampil nama warnanya saja.
  const colorOptions = (colorsQuery.data?.data ?? []).map((c) => ({
    value: c.id,
    label: c.finish ? `${c.name} - ${c.finish.name}` : c.name,
  }));
  const careInstructionOptions = careInstructionsQuery.data ?? [];

  // ------ Media picker ------
  const handlePickMedia = (file: MediaFileDto) => {
    setPreviewById((prev) => ({ ...prev, [file.id]: file.url }));
    if (!pickerTarget) return;
    switch (pickerTarget.kind) {
      case "media":
        if (!media.includes(file.id)) setValue("media", [...media, file.id]);
        break;
      case "productDimension":
        setValue("productDimension.image", file.id);
        break;
      case "boxDimension":
        setValue("boxDimension.image", file.id);
        break;
      case "variant": {
        const current = variants?.[pickerTarget.index]?.images ?? [];
        if (!current.includes(file.id)) {
          setValue(`variant.${pickerTarget.index}.images`, [...current, file.id]);
        }
        break;
      }
    }
  };

  // ------ Submit ------
  const formRef = useRef<HTMLFormElement>(null);
  const [revealRequest, setRevealRequest] = useState(0);
  useEffect(() => {
    if (revealRequest === 0) return;
    // Ditunda satu giliran: tab baru dan pesan error harus sudah ter-render.
    const timer = setTimeout(() => revealFirstError(formRef.current));
    return () => clearTimeout(timer);
  }, [revealRequest]);

  /** Pindah ke tab yang memuat error lalu fokuskan field error pertama di sana. */
  const revealErrors = (fields: string[]) => {
    const tab = firstErrorTab(fields);
    if (tab) setActiveTab(tab);
    setRevealRequest((n) => n + 1);
  };

  const onInvalid = (invalid: FieldErrors<ProductFormData>) => {
    revealErrors(Object.keys(invalid));
    notify.error("Please fix the highlighted fields.", "Product not saved");
  };

  const applyApiErrors = (err: unknown) => {
    // 422: taruh pesan di field yang tepat. Path dari API ("/variants/0/sku") dipetakan ke
    // nama field react-hook-form.
    if (isAppError(err) && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
      const mapped: string[] = [];
      for (const issue of err.details) {
        if (typeof issue !== "object" || issue === null || !("path" in issue)) continue;
        const field = toFormFieldPath(String(issue.path));
        if (!field) continue;
        const message =
          "message" in issue && typeof issue.message === "string" ? issue.message : "Invalid value";
        setError(field as Path<ProductFormData>, { message });
        mapped.push(field.split(".")[0] ?? field);
      }
      if (mapped.length > 0) {
        revealErrors(mapped);
        return;
      }
    }

    const message = errorMessage(err);
    const raw = isAppError(err) ? err.message : "";
    // Error bisnis: kenali yang bisa ditempel ke field.
    if (raw === "base sku already exists" || raw === "sku already exists") {
      setError("baseSku", { message });
      revealErrors(["baseSku"]);
      return;
    }
    const variantSkuMatch = raw.match(/^variant sku must start with (\S+)/);
    if (variantSkuMatch) {
      const idx = variants.findIndex((v) => !v.sku.startsWith(variantSkuMatch[1] ?? ""));
      if (idx >= 0) {
        setError(`variant.${idx}.sku`, { message });
        revealErrors(["variant"]);
        return;
      }
    }
    notify.error(message);
  };

  const createMutation = useCreateProduct();
  const patchMutation = useUpdateProduct();

  const isSaving = createMutation.isPending || patchMutation.isPending;

  const onSubmit = (data: ProductFormData) => {
    if (isNew) {
      createMutation.mutate(data, {
        onSuccess: () => {
          notify.success("Product created");
          navigate("/products");
        },
        onError: applyApiErrors,
      });
    } else {
      patchMutation.mutate(
        { id: id as string, values: data },
        {
          onSuccess: () => {
            notify.success("Product updated");
            navigate("/products");
          },
          onError: applyApiErrors,
        },
      );
    }
  };

  if (!isNew && productQuery.isLoading) {
    return (
      <Container size="xl">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  // Termasuk `400 product not found` (error.code NOT_FOUND).
  if (!isNew && productQuery.isError) {
    return (
      <Container size="xl">
        <PageHeader
          title="Product Not Found"
          actions={
            <Button
              variant="default"
              leftSection={<IconArrowLeft size={16} />}
              onClick={() => navigate("/products")}
            >
              Back to Products
            </Button>
          }
        />
        <Card withBorder>
          <Text c="dimmed" ta="center" py="xl">
            {errorMessage(productQuery.error)}
          </Text>
        </Card>
      </Container>
    );
  }

  return (
    <Container size="xl">
      <PageHeader
        title={isNew ? "Add Product" : "Edit Product"}
        actions={
          <Group>
            <Button variant="light" disabled={isSaving} onClick={() => navigate("/products")}>
              Cancel
            </Button>
            <Button loading={isSaving} onClick={handleSubmit(onSubmit, onInvalid)}>
              Save
            </Button>
          </Group>
        }
      />

      <form ref={formRef} onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate>
        <Tabs value={activeTab} onChange={setActiveTab}>
          <Tabs.List>
            <Tabs.Tab value="general">General</Tabs.Tab>
            <Tabs.Tab value="materials">Materials & Care</Tabs.Tab>
            <Tabs.Tab value="dimension">Dimension</Tabs.Tab>
            <Tabs.Tab value="media">Media</Tabs.Tab>
          </Tabs.List>

          {/* TAB: GENERAL */}
          <Tabs.Panel value="general" pt="md">
            <Stack gap="md">
              {/* Product Information */}
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <Text fw={600}>Product Information</Text>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Stack gap="md">
                    {/* Product name - full width */}
                    <TextInput
                      label="Product Name"
                      placeholder="Enter product name"
                      {...register("productName")}
                      error={errors.productName?.message}
                    />

                    {/* onChange kustom: ikut menulis ulang prefix semua
										    sku varian secara sinkron (handleBaseSkuChange). */}
                    <Controller
                      name="baseSku"
                      control={control}
                      render={({ field }) => (
                        <TextInput
                          label="SKU"
                          placeholder="Enter SKU"
                          value={field.value}
                          onChange={(e) => handleBaseSkuChange(e.currentTarget.value)}
                          onBlur={field.onBlur}
                          error={errors.baseSku?.message}
                        />
                      )}
                    />

                    {/* Category + Status - side by side */}
                    <Grid gap="md">
                      <Grid.Col span={{ base: 12, sm: 6 }}>
                        <Controller
                          name="categoryId"
                          control={control}
                          render={({ field }) => (
                            <Select
                              {...field}
                              value={field.value || null}
                              onChange={(val) => field.onChange(val ?? "")}
                              label="Category"
                              placeholder="Select category"
                              data={categoryOptions}
                              searchable
                              error={errors.categoryId?.message}
                            />
                          )}
                        />
                      </Grid.Col>
                      <Grid.Col span={{ base: 12, sm: 6 }}>
                        <Controller
                          name="status"
                          control={control}
                          render={({ field }) => (
                            <Select
                              {...field}
                              label="Status"
                              placeholder="Select status"
                              data={[...STATUS_OPTIONS]}
                              error={errors.status?.message}
                            />
                          )}
                        />
                      </Grid.Col>
                    </Grid>

                    {/* Description - full width */}
                    <Textarea
                      label="Description"
                      placeholder="Enter product description"
                      rows={4}
                      {...register("description")}
                      error={errors.description?.message}
                    />

                    {/* Low-stock alert - inline sentence */}
                    <div>
                      <Text size="sm" fw={500} mb={4}>
                        Low-stock alert
                      </Text>
                      <Group gap="xs" align="center" wrap="wrap">
                        <Text size="sm">Flag for reorder when stock drops to</Text>
                        <Controller
                          name="lowStockAlert"
                          control={control}
                          render={({ field: { onChange, value } }) => (
                            <NumberInput
                              w={90}
                              min={0}
                              hideControls
                              value={value ?? ""}
                              onChange={(val) =>
                                onChange(typeof val === "number" ? val : undefined)
                              }
                              error={!!errors.lowStockAlert}
                            />
                          )}
                        />
                        <Text size="sm">units or fewer</Text>
                      </Group>
                      <Text size="xs" c="dimmed" mt={4}>
                        Shows up in the Reorder list on the Stocks page.
                      </Text>
                    </div>
                  </Stack>
                </Card.Section>
              </Card>

              {/* Variant & Finishes - starts with one variant */}
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <Group justify="space-between" align="center">
                    <Text fw={600}>Variant & Finishes</Text>
                    <Button
                      type="button"
                      size="sm"
                      variant="light"
                      leftSection={<IconPlus size={14} />}
                      onClick={() => appendVariant(createEmptyVariant())}
                    >
                      Add Variant
                    </Button>
                  </Group>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Stack gap="md">
                    {variantFields.map((field, idx) => {
                      const variantImages = variants?.[idx]?.images ?? [];
                      // Varian lama (punya id): backend mengabaikan
                      // initialStock → input stok disembunyikan. Varian
                      // BARU (dari "Add Variant") tetap menampilkannya.
                      const isExistingVariant = Boolean(variants?.[idx]?.id);
                      // Compare price = harga sebelum diskon; profit =
                      // price - cost. Keduanya UI-only, tidak dikirim ke API.
                      const variantPrice = variants?.[idx]?.price ?? 0;
                      const variantDiscount = variants?.[idx]?.discountPercent ?? 0;
                      const comparePrice =
                        variantDiscount > 0 && variantDiscount < 100
                          ? Math.round(variantPrice / (1 - variantDiscount / 100))
                          : variantPrice;
                      const variantCost = variants?.[idx]?.capitalPrice ?? 0;
                      const profit = variantPrice - variantCost;
                      // Persentase untung/rugi terhadap modal (cost). Tidak
                      // ditampilkan saat cost 0 — pembaginya tidak bermakna.
                      const profitPercent =
                        variantCost > 0 ? Math.round((profit / variantCost) * 100) : null;
                      return (
                        <Paper key={field.id} p="md" radius="md" withBorder>
                          <Stack gap="md">
                            {/* Row 1: Color + SKU + Visibility */}
                            <Grid gap="md">
                              <Grid.Col span={{ base: 12, sm: 4 }}>
                                <Controller
                                  name={`variant.${idx}.colorId`}
                                  control={control}
                                  render={({ field }) => (
                                    <Select
                                      {...field}
                                      value={field.value || null}
                                      onChange={(val) => field.onChange(val ?? "")}
                                      label="Color / Finish"
                                      placeholder="Select color"
                                      data={colorOptions}
                                      searchable
                                      error={errors.variant?.[idx]?.colorId?.message}
                                    />
                                  )}
                                />
                              </Grid.Col>
                              <Grid.Col span={{ base: 12, sm: 4 }}>
                                {/* Prefix "baseSku-" dirender sebagai leftSection —
																    di luar area ketik, jadi tidak mungkin terhapus.
																    Nilai form tetap SKU utuh (prefix + suffix). */}
                                <Controller
                                  name={`variant.${idx}.sku`}
                                  control={control}
                                  render={({ field }) => (
                                    <TextInput
                                      label="SKU"
                                      placeholder={skuPrefix ? "VARIAN" : "Variant SKU"}
                                      leftSection={
                                        skuPrefix ? (
                                          <Text
                                            size="sm"
                                            c="dimmed"
                                            fw={500}
                                            style={{ whiteSpace: "nowrap" }}
                                          >
                                            {skuPrefix}
                                          </Text>
                                        ) : undefined
                                      }
                                      leftSectionWidth={
                                        skuPrefix ? `calc(${skuPrefix.length}ch + 20px)` : undefined
                                      }
                                      leftSectionPointerEvents="none"
                                      value={variantSkuSuffix(field.value, baseSku)}
                                      onChange={(e) => {
                                        const suffix = e.currentTarget.value;
                                        field.onChange(suffix ? skuPrefix + suffix : "");
                                      }}
                                      onBlur={field.onBlur}
                                      error={errors.variant?.[idx]?.sku?.message}
                                    />
                                  )}
                                />
                              </Grid.Col>
                              <Grid.Col span={{ base: 12, sm: 4 }}>
                                <Controller
                                  name={`variant.${idx}.visibility`}
                                  control={control}
                                  render={({ field }) => (
                                    <Select
                                      {...field}
                                      label="Visibility"
                                      data={VISIBILITY_OPTIONS}
                                    />
                                  )}
                                />
                              </Grid.Col>
                            </Grid>

                            {/* Row 2: Price, Cost, Discount, Compare, Marketplace, Stock */}
                            <Grid gap="md">
                              <Grid.Col span={{ base: 6, sm: 2 }}>
                                <Controller
                                  name={`variant.${idx}.price`}
                                  control={control}
                                  render={({ field: { onChange, value } }) => (
                                    <NumberInput
                                      label="Price"
                                      placeholder="0"
                                      leftSection="Rp"
                                      thousandSeparator="."
                                      decimalSeparator=","
                                      hideControls
                                      value={value || ""}
                                      onChange={onChange}
                                      error={errors.variant?.[idx]?.price?.message}
                                    />
                                  )}
                                />
                              </Grid.Col>
                              <Grid.Col span={{ base: 6, sm: 2 }}>
                                <Controller
                                  name={`variant.${idx}.capitalPrice`}
                                  control={control}
                                  render={({ field: { onChange, value } }) => (
                                    <NumberInput
                                      label="Cost"
                                      placeholder="0"
                                      leftSection="Rp"
                                      thousandSeparator="."
                                      decimalSeparator=","
                                      hideControls
                                      value={value || ""}
                                      onChange={onChange}
                                      error={errors.variant?.[idx]?.capitalPrice?.message}
                                    />
                                  )}
                                />
                                {/* Profit = price - cost, UI-only. */}
                                <Text size="xs" c={profit < 0 ? "red" : "green"} fw={700} mt={4}>
                                  Profit: {formatCurrency(profit)}
                                  {profitPercent !== null && ` (${profitPercent}%)`}
                                </Text>
                              </Grid.Col>
                              <Grid.Col span={{ base: 6, sm: 2 }}>
                                <Controller
                                  name={`variant.${idx}.discountPercent`}
                                  control={control}
                                  render={({ field: { onChange, value } }) => (
                                    <NumberInput
                                      label="Discount"
                                      placeholder="0"
                                      suffix="%"
                                      hideControls
                                      value={value || ""}
                                      onChange={(val) =>
                                        onChange(typeof val === "number" ? val : 0)
                                      }
                                      error={errors.variant?.[idx]?.discountPercent?.message}
                                    />
                                  )}
                                />
                              </Grid.Col>
                              <Grid.Col span={{ base: 6, sm: 2 }}>
                                {/* UI-only: otomatis dihitung dari
																    price+discount, tidak dikirim ke API. */}
                                <NumberInput
                                  label="Compare Price"
                                  placeholder="0"
                                  leftSection="Rp"
                                  thousandSeparator="."
                                  decimalSeparator=","
                                  hideControls
                                  value={comparePrice || ""}
                                  disabled
                                />
                              </Grid.Col>
                              <Grid.Col span={{ base: 6, sm: 2 }}>
                                <Controller
                                  name={`variant.${idx}.marketplacePrice`}
                                  control={control}
                                  render={({ field: { onChange, value } }) => (
                                    <NumberInput
                                      label="Marketplace"
                                      placeholder="0"
                                      leftSection="Rp"
                                      thousandSeparator="."
                                      decimalSeparator=","
                                      hideControls
                                      value={value || ""}
                                      onChange={(val) =>
                                        onChange(typeof val === "number" ? val : undefined)
                                      }
                                      error={errors.variant?.[idx]?.marketplacePrice?.message}
                                    />
                                  )}
                                />
                              </Grid.Col>
                              {!isExistingVariant && (
                                <Grid.Col span={{ base: 6, sm: 2 }}>
                                  <Controller
                                    name={`variant.${idx}.initialStock`}
                                    control={control}
                                    render={({ field: { onChange, value } }) => (
                                      <NumberInput
                                        label="Initial Stock"
                                        placeholder="0"
                                        hideControls
                                        value={value || ""}
                                        onChange={onChange}
                                        error={errors.variant?.[idx]?.initialStock?.message}
                                      />
                                    )}
                                  />
                                </Grid.Col>
                              )}
                            </Grid>

                            {/* Row 3: Images picker + preview */}
                            <div>
                              <Text size="sm" fw={500} mb="xs">
                                Images
                              </Text>
                              <Group gap="sm" align="flex-start" wrap="wrap">
                                <Paper
                                  radius="md"
                                  onClick={() => setPickerTarget({ kind: "variant", index: idx })}
                                  style={{
                                    border: "2px dashed var(--mantine-color-gray-3)",
                                    textAlign: "center",
                                    cursor: "pointer",
                                    width: 165,
                                    height: 165,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  <Stack align="center" gap={4}>
                                    <IconUpload size={20} color="gray" />
                                    <Text size="xs" c="dimmed">
                                      Select
                                    </Text>
                                  </Stack>
                                </Paper>
                                {variantImages.map((mediaId, imgIdx) => (
                                  <div key={mediaId} style={{ position: "relative" }}>
                                    <Image
                                      src={previewUrl(mediaId)}
                                      w={165}
                                      h={165}
                                      radius="md"
                                      fit="cover"
                                      alt="Variant image"
                                    />
                                    <Button
                                      type="button"
                                      size="compact-xs"
                                      color="red"
                                      variant="filled"
                                      onClick={() =>
                                        setValue(
                                          `variant.${idx}.images`,
                                          variantImages.filter((_, i) => i !== imgIdx),
                                        )
                                      }
                                      style={{
                                        position: "absolute",
                                        top: 4,
                                        right: 4,
                                        padding: 0,
                                        width: 20,
                                        height: 20,
                                      }}
                                    >
                                      <IconX size={12} />
                                    </Button>
                                  </div>
                                ))}
                              </Group>
                              {errors.variant?.[idx]?.images && (
                                <Text size="xs" c="red" mt={4} data-field-error>
                                  {errors.variant[idx]?.images?.message}
                                </Text>
                              )}
                            </div>

                            {/* Remove variant (kept disabled when it is the last one) */}
                            <Group justify="flex-end">
                              <Button
                                type="button"
                                color="red"
                                variant="subtle"
                                size="xs"
                                leftSection={<IconTrash size={14} />}
                                disabled={variantFields.length === 1}
                                onClick={() => removeVariant(idx)}
                              >
                                Remove Variant
                              </Button>
                            </Group>
                          </Stack>
                        </Paper>
                      );
                    })}
                  </Stack>
                  {errors.variant?.message && (
                    <Text size="xs" c="red" mt={4} data-field-error>
                      {errors.variant.message}
                    </Text>
                  )}
                </Card.Section>
              </Card>
            </Stack>
          </Tabs.Panel>

          {/* TAB: MATERIALS & CARE */}
          <Tabs.Panel value="materials" pt="md">
            <Stack gap="md">
              {/* Material Information */}
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <div>
                    <Text fw={600}>Material Information</Text>
                    <Text size="sm" c="dimmed">
                      Describe the materials used in this product.
                    </Text>
                  </div>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Textarea
                    placeholder="Enter material information"
                    rows={4}
                    {...register("materialInformation")}
                    error={errors.materialInformation?.message}
                  />
                </Card.Section>
              </Card>

              {/* Care Instructions — opsi dinamis dari GET /care-instructions */}
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <div>
                    <Text fw={600}>Care Instructions</Text>
                    <Text size="sm" c="dimmed">
                      Select all care instructions that apply to this product. Care guidance will be
                      shown on the product page.
                    </Text>
                  </div>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Controller
                    name="careInstructionIds"
                    control={control}
                    render={({ field: { value, onChange } }) => (
                      <Stack gap="xs">
                        {careInstructionOptions.length === 0 && (
                          <Text size="sm" c="dimmed">
                            {careInstructionsQuery.isLoading
                              ? "Loading care instructions..."
                              : "No care instructions yet."}
                          </Text>
                        )}
                        {careInstructionOptions.length === 0 &&
                          !careInstructionsQuery.isLoading && (
                            <IfCan code="care_instruction.create">
                              <Anchor component={Link} to="/care-instructions" size="sm">
                                Add care instructions
                              </Anchor>
                            </IfCan>
                          )}
                        {careInstructionOptions.map((option) => (
                          <Checkbox
                            key={option.id}
                            label={option.instruction}
                            checked={value?.includes(option.id) || false}
                            onChange={(e) => {
                              if (e.currentTarget.checked) {
                                onChange([...(value || []), option.id]);
                              } else {
                                onChange((value || []).filter((v) => v !== option.id));
                              }
                            }}
                          />
                        ))}
                        {errors.careInstructionIds && (
                          <Text size="xs" c="red" data-field-error>
                            {errors.careInstructionIds.message}
                          </Text>
                        )}
                      </Stack>
                    )}
                  />
                </Card.Section>
              </Card>
            </Stack>
          </Tabs.Panel>

          {/* TAB: DIMENSION - split into two columns */}
          <Tabs.Panel value="dimension" pt="md">
            <Grid gap="md">
              {/* Product Dimension */}
              <Grid.Col span={{ base: 12, md: 6 }}>
                <Card withBorder h="100%">
                  <Card.Section inheritPadding py="md" pb="lg">
                    <div>
                      <Text fw={600}>Product Dimension</Text>
                      <Text size="sm" c="dimmed" mih={72}>
                        Upload your dimension diagram — typically a photo with width/depth/height
                        labelled directly on the product. This is what appears on the storefront.
                      </Text>
                    </div>
                  </Card.Section>
                  <Card.Section inheritPadding pb="md">
                    <Stack gap="md">
                      {productDimensionImage ? (
                        <div style={{ position: "relative" }}>
                          {/* Rasio 1:1, lebar penuh mengikuti kolom card. */}
                          <AspectRatio ratio={1}>
                            <Image
                              src={previewUrl(productDimensionImage)}
                              radius="md"
                              fit="cover"
                              alt="Product dimension diagram"
                              style={{ cursor: "pointer" }}
                              onClick={() => setPickerTarget({ kind: "productDimension" })}
                            />
                          </AspectRatio>
                          <Button
                            type="button"
                            size="compact-xs"
                            color="red"
                            variant="filled"
                            onClick={() => setValue("productDimension.image", "")}
                            style={{
                              position: "absolute",
                              top: 6,
                              right: 6,
                              padding: 0,
                              width: 24,
                              height: 24,
                            }}
                          >
                            <IconX size={14} />
                          </Button>
                        </div>
                      ) : (
                        <Paper
                          p="lg"
                          radius="md"
                          onClick={() => setPickerTarget({ kind: "productDimension" })}
                          style={{
                            border: "2px dashed var(--mantine-color-gray-3)",
                            textAlign: "center",
                            cursor: "pointer",
                            minHeight: "150px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Stack align="center">
                            <IconUpload size={24} color="gray" />
                            <Text size="sm" c="dimmed">
                              Select dimension diagram
                            </Text>
                          </Stack>
                        </Paper>
                      )}
                      {errors.productDimension?.image && (
                        <Text size="xs" c="red" data-field-error>
                          {errors.productDimension.image.message}
                        </Text>
                      )}
                      {/* Width / Depth / Height / Weight - side by side */}
                      <Grid gap="md">
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="productDimension.width"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Width (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.productDimension?.width?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="productDimension.depth"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Depth (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.productDimension?.depth?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="productDimension.height"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Height (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.productDimension?.height?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="productDimension.weight"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Weight (kg)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.productDimension?.weight?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                      </Grid>
                    </Stack>
                  </Card.Section>
                </Card>
              </Grid.Col>

              {/* Box Dimension */}
              <Grid.Col span={{ base: 12, md: 6 }}>
                <Card withBorder h="100%">
                  <Card.Section inheritPadding py="md" pb="lg">
                    <div>
                      <Text fw={600}>Box Dimensions</Text>
                      <Text size="sm" c="dimmed" mih={72}>
                        Upload your shipping-box diagram. Used by shipping zones to calculate
                        freight.
                      </Text>
                    </div>
                  </Card.Section>
                  <Card.Section inheritPadding pb="md">
                    <Stack gap="md">
                      {boxDimensionImage ? (
                        <div style={{ position: "relative" }}>
                          {/* Rasio 1:1, lebar penuh mengikuti kolom card. */}
                          <AspectRatio ratio={1}>
                            <Image
                              src={previewUrl(boxDimensionImage)}
                              radius="md"
                              fit="cover"
                              alt="Box dimension diagram"
                              style={{ cursor: "pointer" }}
                              onClick={() => setPickerTarget({ kind: "boxDimension" })}
                            />
                          </AspectRatio>
                          <Button
                            type="button"
                            size="compact-xs"
                            color="red"
                            variant="filled"
                            onClick={() => setValue("boxDimension.image", "")}
                            style={{
                              position: "absolute",
                              top: 6,
                              right: 6,
                              padding: 0,
                              width: 24,
                              height: 24,
                            }}
                          >
                            <IconX size={14} />
                          </Button>
                        </div>
                      ) : (
                        <Paper
                          p="lg"
                          radius="md"
                          onClick={() => setPickerTarget({ kind: "boxDimension" })}
                          style={{
                            border: "2px dashed var(--mantine-color-gray-3)",
                            textAlign: "center",
                            cursor: "pointer",
                            minHeight: "150px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Stack align="center">
                            <IconUpload size={24} color="gray" />
                            <Text size="sm" c="dimmed">
                              Select box diagram
                            </Text>
                          </Stack>
                        </Paper>
                      )}
                      {errors.boxDimension?.image && (
                        <Text size="xs" c="red" data-field-error>
                          {errors.boxDimension.image.message}
                        </Text>
                      )}
                      {/* Box W / D / H / Weight - side by side */}
                      <Grid gap="md">
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="boxDimension.width"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Box W (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.boxDimension?.width?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="boxDimension.depth"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Box D (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.boxDimension?.depth?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="boxDimension.height"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Box H (cm)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.boxDimension?.height?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                        <Grid.Col span={{ base: 12, sm: 4 }}>
                          <Controller
                            name="boxDimension.weight"
                            control={control}
                            render={({ field: { onChange, value } }) => (
                              <NumberInput
                                label="Box Weight (kg)"
                                placeholder="0"
                                hideControls
                                value={value ?? ""}
                                onChange={onChange}
                                error={errors.boxDimension?.weight?.message}
                              />
                            )}
                          />
                        </Grid.Col>
                      </Grid>
                    </Stack>
                  </Card.Section>
                </Card>
              </Grid.Col>
            </Grid>
          </Tabs.Panel>

          {/* TAB: MEDIA */}
          <Tabs.Panel value="media" pt="md">
            <Stack gap="md">
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <div>
                    <Text fw={600}>Media Overview</Text>
                    <Text size="sm" c="dimmed">
                      Select product images from the media library. These images will be displayed
                      on the product detail page.
                    </Text>
                  </div>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Stack gap="md">
                    <Paper
                      p="lg"
                      radius="md"
                      onClick={() => setPickerTarget({ kind: "media" })}
                      style={{
                        border: "2px dashed var(--mantine-color-gray-3)",
                        textAlign: "center",
                        cursor: "pointer",
                        minHeight: "200px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Stack align="center">
                        <IconUpload size={32} color="gray" />
                        <div>
                          <Text size="sm" fw={500}>
                            Click to select images from the media library
                          </Text>
                          <Text size="xs" c="dimmed">
                            Upload new files from the Media page
                          </Text>
                        </div>
                      </Stack>
                    </Paper>

                    {/* Preview of selected images */}
                    {media && media.length > 0 ? (
                      <Grid gap="md">
                        {media.map((mediaId, imgIdx) => (
                          <Grid.Col key={mediaId} span={{ base: 6, sm: 4, md: 3 }}>
                            <div style={{ position: "relative" }}>
                              <Image
                                src={previewUrl(mediaId)}
                                radius="md"
                                fit="cover"
                                h={160}
                                alt="Product media"
                              />
                              <Button
                                type="button"
                                size="compact-xs"
                                color="red"
                                variant="filled"
                                onClick={() =>
                                  setValue(
                                    "media",
                                    media.filter((_, i) => i !== imgIdx),
                                  )
                                }
                                style={{
                                  position: "absolute",
                                  top: 6,
                                  right: 6,
                                  padding: 0,
                                  width: 24,
                                  height: 24,
                                }}
                              >
                                <IconX size={14} />
                              </Button>
                            </div>
                          </Grid.Col>
                        ))}
                      </Grid>
                    ) : (
                      <Text size="sm" c="dimmed">
                        No images selected yet.
                      </Text>
                    )}
                    {errors.media && (
                      <Text size="xs" c="red" data-field-error>
                        {errors.media.message}
                      </Text>
                    )}
                  </Stack>
                </Card.Section>
              </Card>
            </Stack>
          </Tabs.Panel>
        </Tabs>

        {/* Previous / Next tab navigation */}
        <Group justify="space-between" mt="xl">
          <Button
            type="button"
            variant="default"
            leftSection={<IconChevronLeft size={16} />}
            disabled={currentTabIndex <= 0}
            onClick={goToPrevTab}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="default"
            rightSection={<IconChevronRight size={16} />}
            disabled={currentTabIndex >= TAB_ORDER.length - 1}
            onClick={goToNextTab}
          >
            Next
          </Button>
        </Group>
      </form>

      <MediaPickerModal
        opened={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelect={handlePickMedia}
      />
    </Container>
  );
}
