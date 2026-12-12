import { zodResolver } from "@hookform/resolvers/zod";
import type { AdminProductDetailDto, CollectionDetailDto, MediaFileDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Image,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import {
  IconArrowLeft,
  IconChevronDown,
  IconChevronUp,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { Controller, type Path, useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { isAppError } from "@/application/shared/app-error";
import { MediaPickerModal } from "@/presentation/components/media/MediaPickerModal";
import { PageHeader } from "@/presentation/components/PageHeader";
import {
  useCollection,
  useCreateCollection,
  useUpdateCollection,
} from "@/presentation/hooks/collections";
import { useLoadProduct, useProducts } from "@/presentation/hooks/products";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { revealFirstError } from "@/presentation/lib/reveal-error";
import { type CollectionFormData, collectionSchema } from "./collectionSchema";

/** Label varian yang sudah dipilih — form hanya menyimpan id-nya. */
type VariantLabel = { name: string; sku: string };

/** Ke field mana hasil pilihan MediaPickerModal ditulis. */
type PickerTarget = "cover" | "hero";

const COVER_PLACEHOLDER = "https://placehold.co/600x400?text=No+Image";
const HERO_PLACEHOLDER = "https://placehold.co/1200x400?text=No+Image";

/** Nama field backend (path error 422) -> nama field form lama. */
const SERVER_FIELD_TO_FORM: Record<string, Path<CollectionFormData>> = {
  name: "name",
  slug: "slug",
  status: "status",
  coverMediaId: "coverId",
  bannerMediaId: "heroId",
  variantIds: "productIds",
};

/** Mapping response GET /collections/:id → nilai form. */
function toFormValues(detail: CollectionDetailDto): CollectionFormData {
  return {
    name: detail.name,
    slug: detail.slug,
    status: detail.status,
    coverId: detail.coverImage?.id ?? "",
    heroId: detail.bannerImage?.id ?? "",
    // `items` sudah terurut by `sortOrder` dari server.
    productIds: detail.items.map((item) => item.variantId),
  };
}

export function CollectionEditor() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  usePageTitle(isEdit ? "Edit Collection" : "Add Collection");

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm<CollectionFormData>({
    resolver: zodResolver(collectionSchema),
    // Fokus diatur `revealErrors`: bawaan RHF tidak menggulir ke error pada kartu gambar.
    shouldFocusError: false,
    defaultValues: {
      name: "",
      slug: "",
      status: "draft",
      coverId: "",
      heroId: "",
      productIds: [],
    },
  });

  // Katalog label varian terpilih (id → nama+sku) — form hanya menyimpan id.
  const [variantLabels, setVariantLabels] = useState<Record<string, VariantLabel>>({});
  // Preview gambar hasil picker; fallback ke url dari response detail.
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [heroPreview, setHeroPreview] = useState<string | null>(null);

  // Mode EDIT: load detail lalu prefill form lewat reset() di effect bawah.
  const detailQuery = useCollection(id);

  const detail = detailQuery.data;
  useEffect(() => {
    if (!detail) return;
    reset(toFormValues(detail));
    setVariantLabels((prev) => {
      const next = { ...prev };
      for (const item of detail.items) {
        next[item.variantId] = { name: item.productName, sku: item.sku };
      }
      return next;
    });
  }, [detail, reset]);

  // ------ Picker produk (2 level: produk → varian) ------
  // Kotak pencarian produk = filter UI sesaat, tetap pakai useState.
  const [productSearch, setProductSearch] = useState("");
  const [debouncedProductSearch] = useDebouncedValue(productSearch, 300);
  // Produk yang diklik user — dropdown pindah menampilkan varian-nya.
  const [pickedProduct, setPickedProduct] = useState<AdminProductDetailDto | null>(null);
  const productIds = watch("productIds");

  const hasSearch = debouncedProductSearch.trim().length > 0;
  // Pencarian hanya jalan kalau ada kata kunci; tanpa itu daftar produk bukan saran.
  const searchQuery = useProducts(
    { page: 1, limit: 10, search: debouncedProductSearch },
    hasSearch,
  );
  const productSuggestions = hasSearch ? (searchQuery.data?.data ?? []) : [];

  // Klik produk → fetch detail untuk mendapatkan daftar variannya.
  const pickProductMutation = useLoadProduct();
  const pickProduct = (productId: string) =>
    pickProductMutation.mutate(productId, {
      onSuccess: (product) => setPickedProduct(product),
      onError: (err) => notify.error(errorMessage(err)),
    });

  const addVariant = (variantId: string, label: VariantLabel) => {
    if (!productIds.includes(variantId)) {
      setValue("productIds", [...productIds, variantId]);
    }
    setVariantLabels((prev) => ({ ...prev, [variantId]: label }));
    setPickedProduct(null);
    setProductSearch("");
  };

  const removeProduct = (variantId: string) => {
    setValue(
      "productIds",
      productIds.filter((pid) => pid !== variantId),
    );
  };

  const moveProduct = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= productIds.length) return;
    const next = [...productIds];
    const current = next[index];
    const other = next[target];
    if (current === undefined || other === undefined) return;
    next[index] = other;
    next[target] = current;
    setValue("productIds", next);
  };

  const dropdownOpen = pickedProduct !== null || productSuggestions.length > 0;

  // ------ Media picker ------
  const handlePickMedia = (file: MediaFileDto) => {
    if (!pickerTarget) return;
    const url = file.url;
    if (pickerTarget === "cover") {
      setValue("coverId", file.id, { shouldValidate: true });
      setCoverPreview(url);
    } else {
      setValue("heroId", file.id, { shouldValidate: true });
      setHeroPreview(url);
    }
  };

  const coverSrc = coverPreview ?? detail?.coverImage?.url ?? COVER_PLACEHOLDER;
  const heroSrc = heroPreview ?? detail?.bannerImage?.url ?? HERO_PLACEHOLDER;

  // ------ Submit ------
  const containerRef = useRef<HTMLDivElement>(null);
  const [revealRequest, setRevealRequest] = useState(0);
  useEffect(() => {
    if (revealRequest === 0) return;
    // Ditunda satu giliran: pesan error harus sudah ter-render.
    const timer = setTimeout(() => revealFirstError(containerRef.current));
    return () => clearTimeout(timer);
  }, [revealRequest]);
  const revealErrors = () => setRevealRequest((n) => n + 1);

  const onInvalid = () => {
    revealErrors();
    notify.error("Please fix the highlighted fields.", "Collection not saved");
  };

  const applyApiErrors = (err: unknown) => {
    // 422: taruh pesan di field yang tepat — nama field backend dipetakan ke nama field form.
    if (isAppError(err) && err.code === "VALIDATION_ERROR" && Array.isArray(err.details)) {
      let mapped = false;
      for (const issue of err.details) {
        if (typeof issue !== "object" || issue === null || !("path" in issue)) continue;
        const field =
          SERVER_FIELD_TO_FORM[String(issue.path).replace(/^\//, "").split("/")[0] ?? ""];
        if (!field) continue;
        const message =
          "message" in issue && typeof issue.message === "string" ? issue.message : "Invalid value";
        setError(field, { message });
        mapped = true;
      }
      if (mapped) {
        revealErrors();
        return;
      }
    }
    // Error bisnis (slug already exists, cover/banner media not found, variant not found)
    // cukup lewat toast.
    notify.error(errorMessage(err));
  };

  const createMutation = useCreateCollection();
  const updateMutation = useUpdateCollection();

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const onSubmit = (data: CollectionFormData) => {
    // PATCH partial, tapi editor selalu menampilkan daftar lengkap — use case mengirim
    // semua field supaya `variantIds` (replace-all) sesuai yang terlihat.
    if (isEdit) {
      updateMutation.mutate(
        { id: id as string, values: data },
        {
          onSuccess: () => {
            notify.success("Collection updated");
            navigate("/collections");
          },
          onError: applyApiErrors,
        },
      );
    } else {
      createMutation.mutate(data, {
        onSuccess: () => {
          notify.success("Collection created");
          navigate("/collections");
        },
        onError: applyApiErrors,
      });
    }
  };

  if (isEdit && detailQuery.isLoading) {
    return (
      <Container size="xl">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  // Termasuk `400 collection not found` (error.code NOT_FOUND).
  if (isEdit && detailQuery.isError) {
    return (
      <Container size="xl">
        <PageHeader
          title="Collection Not Found"
          actions={
            <Button
              variant="default"
              leftSection={<IconArrowLeft size={16} />}
              onClick={() => navigate("/collections")}
            >
              Back to Collections
            </Button>
          }
        />
        <Card withBorder>
          <Text c="dimmed" ta="center" py="xl">
            {errorMessage(detailQuery.error)}
          </Text>
        </Card>
      </Container>
    );
  }

  return (
    <Container size="xl" ref={containerRef}>
      <PageHeader
        title={isEdit ? "Edit Collection" : "Add Collection"}
        subtitle="Create a new collections and curate the products that define it."
        actions={
          <Group gap="sm">
            <Button variant="default" disabled={isSaving} onClick={() => navigate("/collections")}>
              Cancel
            </Button>
            <Button loading={isSaving} onClick={handleSubmit(onSubmit, onInvalid)}>
              Save
            </Button>
          </Group>
        }
      />

      <Grid gap="lg">
        {/* KOLOM KIRI */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          {/* Group: Collection Information */}
          <Card withBorder mb="lg">
            <Stack gap="md">
              <Text fw={600}>Collection Information</Text>
              <TextInput
                label="Name"
                placeholder="Collection name"
                {...register("name")}
                error={errors.name?.message}
              />
              <TextInput
                label="Slug"
                placeholder="collection-slug"
                {...register("slug")}
                error={errors.slug?.message}
              />
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Select
                    label="Status"
                    data={[
                      { value: "draft", label: "Draft" },
                      { value: "published", label: "Published" },
                    ]}
                    value={field.value}
                    onChange={field.onChange}
                    error={errors.status?.message}
                  />
                )}
              />
            </Stack>
          </Card>

          {/* Group: Products in Collection */}
          <Card withBorder>
            <Stack gap="md">
              <div>
                <Text fw={600}>Products in Collection</Text>
                <Text size="sm" c="dimmed">
                  Type to find a product, pick one of its variants to add. Use the arrows to
                  reorder.
                </Text>
              </div>

              {/* Search input */}
              <div style={{ position: "relative" }}>
                <TextInput
                  placeholder="Search products..."
                  leftSection={<IconSearch size={16} />}
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.currentTarget.value);
                    // Ketikan baru = kembali ke mode pencarian produk.
                    setPickedProduct(null);
                  }}
                />
                {/* Dropdown: hasil pencarian produk, atau varian dari
								    produk yang diklik (pickedProduct). */}
                {dropdownOpen && (
                  <Card
                    withBorder
                    p="xs"
                    style={{
                      position: "absolute",
                      zIndex: 10,
                      width: "100%",
                      marginTop: 4,
                      maxHeight: 240,
                      overflowY: "auto",
                    }}
                  >
                    {pickedProduct ? (
                      <Stack gap={4}>
                        <Button
                          variant="subtle"
                          size="xs"
                          justify="flex-start"
                          leftSection={<IconArrowLeft size={14} />}
                          onClick={() => setPickedProduct(null)}
                        >
                          Back
                        </Button>
                        {pickedProduct.variants.length === 0 && (
                          <Text size="sm" c="dimmed" px="sm">
                            No variants in this product.
                          </Text>
                        )}
                        {pickedProduct.variants.map((variant) => (
                          <Button
                            key={variant.id}
                            variant="subtle"
                            justify="flex-start"
                            fullWidth
                            disabled={productIds.includes(variant.id)}
                            onClick={() =>
                              addVariant(variant.id, {
                                name: pickedProduct.name,
                                sku: variant.sku,
                              })
                            }
                          >
                            {pickedProduct.name} — {variant.sku}
                          </Button>
                        ))}
                      </Stack>
                    ) : (
                      <Stack gap={4}>
                        {productSuggestions.map((p) => (
                          <Button
                            key={p.id}
                            variant="subtle"
                            justify="flex-start"
                            fullWidth
                            loading={
                              pickProductMutation.isPending &&
                              pickProductMutation.variables === p.id
                            }
                            onClick={() => pickProduct(p.id)}
                          >
                            {p.name} ({p.baseSku})
                          </Button>
                        ))}
                      </Stack>
                    )}
                  </Card>
                )}
              </div>

              {/* List varian yang sudah ditambahkan */}
              <Stack
                gap="xs"
                style={{
                  minHeight: 250,
                }}
              >
                {productIds.length === 0 && (
                  <Text size="sm" c="dimmed">
                    No products added yet.
                  </Text>
                )}
                {productIds.map((pid, index) => {
                  const label = variantLabels[pid];
                  return (
                    <Group key={pid} justify="space-between" wrap="nowrap">
                      <Group gap="sm" wrap="nowrap">
                        <Stack gap={2}>
                          <ActionIcon
                            size="sm"
                            variant="subtle"
                            color="gray"
                            disabled={index === 0}
                            onClick={() => moveProduct(index, "up")}
                            aria-label="Move up"
                          >
                            <IconChevronUp size={14} />
                          </ActionIcon>
                          <ActionIcon
                            size="sm"
                            variant="subtle"
                            color="gray"
                            disabled={index === productIds.length - 1}
                            onClick={() => moveProduct(index, "down")}
                            aria-label="Move down"
                          >
                            <IconChevronDown size={14} />
                          </ActionIcon>
                        </Stack>
                        <Text size="sm">{label ? `${label.name} — ${label.sku}` : pid}</Text>
                      </Group>
                      <Button
                        size="xs"
                        color="red"
                        variant="subtle"
                        leftSection={<IconTrash size={14} />}
                        onClick={() => removeProduct(pid)}
                      >
                        Remove
                      </Button>
                    </Group>
                  );
                })}
              </Stack>
            </Stack>
          </Card>
        </Grid.Col>

        {/* KOLOM KANAN */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          {/* Group: Cover Image */}
          <Card withBorder mb="lg">
            <Stack gap="md">
              <div>
                <Text fw={600}>Cover Image</Text>
                <Text size="sm" c="dimmed">
                  The main image people see in the Collections list and on the storefront grid.
                </Text>
              </div>
              <Image src={coverSrc} alt="Cover preview" radius="md" />
              {errors.coverId && (
                <Text size="xs" c="red" data-field-error>
                  {errors.coverId.message}
                </Text>
              )}
              <Button variant="default" onClick={() => setPickerTarget("cover")}>
                Choose image
              </Button>
            </Stack>
          </Card>

          {/* Group: Product Showcase Hero */}
          <Card withBorder>
            <Stack gap="md">
              <div>
                <Text fw={600}>Product Showcase Hero</Text>
                <Text size="sm" c="dimmed">
                  Wide banner shown at the top of this collection's page on the storefront.
                </Text>
              </div>
              <Image src={heroSrc} alt="Hero preview" radius="md" />
              {errors.heroId && (
                <Text size="xs" c="red" data-field-error>
                  {errors.heroId.message}
                </Text>
              )}
              <Button variant="default" onClick={() => setPickerTarget("hero")}>
                Choose image
              </Button>
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>

      <MediaPickerModal
        opened={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelect={handlePickMedia}
      />
    </Container>
  );
}
