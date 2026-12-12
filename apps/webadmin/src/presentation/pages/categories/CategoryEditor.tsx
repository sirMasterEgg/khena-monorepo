import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  NumberInput,
  Radio,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useNavigate, useParams } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import {
  useCategory,
  useCountCategoriesByRoomType,
  useCreateCategory,
  useUpdateCategory,
} from "@/presentation/hooks/categories";
import {
  useCreateRoomType,
  useDeleteRoomType,
  useRoomTypeOptions,
} from "@/presentation/hooks/room-types";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { type CategoryFormData, categorySchema } from "./categorySchema";

export function CategoryEditor() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  usePageTitle(isEdit ? "Edit Category" : "Add Category");

  const { data: category, isLoading } = useCategory(id);

  const { options: roomTypeOptions } = useRoomTypeOptions();

  // `values` (bukan `defaultValues`) supaya form ikut ter-update saat data detail datang.
  const values = useMemo<CategoryFormData | undefined>(
    () =>
      category
        ? {
            category: category.name,
            roomTypeId: category.roomType.id,
            order: category.sortOrder,
            status: category.status,
          }
        : undefined,
    [category],
  );

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      category: "",
      roomTypeId: "",
      order: 0,
      status: "draft",
    },
    values,
  });

  // Nama room type baru disimpan di state lokal — field form `roomTypeId`
  // SELALU berisi uuid (atau string kosong), tidak pernah teks nama.
  const [isAddingRoomType, setIsAddingRoomType] = useState(false);
  const [newRoomTypeName, setNewRoomTypeName] = useState("");

  const createRoomTypeMutation = useCreateRoomType();

  const handleAddRoomType = () => {
    const name = newRoomTypeName.trim();
    if (!name) return;

    // Cegah duplikat di sisi client — backend tidak mendokumentasikan CONFLICT
    // untuk POST /room-types, jadi asumsikan nama dobel dibolehkan.
    const existing = roomTypeOptions.find(
      (o) => o.label.trim().toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      setValue("roomTypeId", existing.value, { shouldValidate: true });
      setIsAddingRoomType(false);
      setNewRoomTypeName("");
      return;
    }

    createRoomTypeMutation.mutate(name, {
      // Hook sudah menunggu daftar opsi ter-refresh, jadi <Select> punya option dgn id ini.
      onSuccess: (created) => {
        setValue("roomTypeId", created.id, { shouldValidate: true });
        setIsAddingRoomType(false);
        setNewRoomTypeName("");
        notify.success("Room type created");
      },
      onError: (error) => notify.error(errorMessage(error)),
    });
  };

  // Room type yang sedang terpilih — dibaca dari field form, bukan state terpisah.
  const selectedRoomTypeId = useWatch({ control, name: "roomTypeId" });
  const selectedRoomTypeName =
    roomTypeOptions.find((o) => o.value === selectedRoomTypeId)?.label ?? "";

  const deleteRoomTypeMutation = useDeleteRoomType();
  // Dipicu aksi user (bukan render), jadi mutation.
  const checkUsageMutation = useCountCategoriesByRoomType();

  const deleteRoomType = (roomTypeId: string) =>
    deleteRoomTypeMutation.mutate(roomTypeId, {
      onSuccess: () => {
        // WAJIB: field form tidak boleh menyimpan uuid yang sudah dihapus,
        // kalau tidak submit akan gagal dgn 400 room type not found.
        setValue("roomTypeId", "", { shouldValidate: true });
        notify.success("Room type deleted");
      },
      onError: (error) => notify.error(errorMessage(error)),
    });

  const checkUsageAndDelete = (roomTypeId: string) =>
    checkUsageMutation.mutate(roomTypeId, {
      onSuccess: (usageCount) => {
        if (usageCount > 0) {
          notify.error(
            `This room type is still used by ${usageCount} category. ` +
              `Edit or delete those categories before deleting this room type.`,
          );
          return;
        }

        modals.openConfirmModal({
          title: "Delete room type",
          children: (
            <Text size="sm">
              Delete <strong>{selectedRoomTypeName}</strong>? This action cannot be undone.
            </Text>
          ),
          labels: { confirm: "Delete", cancel: "Cancel" },
          confirmProps: { color: "red" },
          onConfirm: () => deleteRoomType(roomTypeId),
        });
      },
      // Gagal menghitung = status pemakaian tidak diketahui → jangan hapus.
      onError: (error) => notify.error(errorMessage(error)),
    });

  const isRoomTypeBusy = checkUsageMutation.isPending || deleteRoomTypeMutation.isPending;

  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const mutation = isEdit ? updateMutation : createMutation;

  const onSubmit = (data: CategoryFormData) => {
    const input = {
      roomTypeId: data.roomTypeId,
      name: data.category,
      status: data.status,
      sortOrder: data.order,
    };
    const handlers = {
      onSuccess: () => {
        notify.success(isEdit ? "Category updated" : "Category created");
        navigate("/categories");
      },
      onError: (error: unknown) => notify.error(errorMessage(error)),
    };
    if (isEdit) updateMutation.mutate({ id: id as string, input }, handlers);
    else createMutation.mutate(input, handlers);
  };

  if (isEdit && isLoading) {
    return (
      <Container size="xl">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  return (
    <Container size="xl">
      <PageHeader
        title={isEdit ? "Edit Category" : "Add Category"}
        subtitle={
          isEdit
            ? "Update this category's details and visibility."
            : "Create a new category and curate the products that define it."
        }
        actions={
          <Group gap="sm">
            <Button type="button" variant="default" onClick={() => navigate("/categories")}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmit(onSubmit)}
              loading={mutation.isPending}
              disabled={mutation.isPending}
            >
              Save
            </Button>
          </Group>
        }
      />

      <Grid gap="lg">
        {/* KOLOM KIRI */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          {/* Group: Category Information */}
          <Card withBorder>
            <Stack gap="md">
              <Text fw={600}>Category Information</Text>
              <TextInput
                label="Category name"
                description="This name must exactly match the Category field on products."
                placeholder="e.g., Seating"
                {...register("category")}
                error={errors.category?.message}
              />

              <Stack gap="xs">
                <div>
                  <Text fw={500} size="sm">
                    Room Type
                  </Text>
                  <Text size="xs" c="dimmed">
                    Groups this category under a heading in the SHOP hover menu.
                  </Text>
                </div>
                {/*
								  Saat <Select> menampilkan error, tingginya bertambah karena teks
								  error di bawahnya. Dgn flex-end tombol ikut turun sejajar teks
								  error; pakai flex-start supaya tombol tetap sejajar dgn input.
								*/}
                <Group gap="sm" align={errors.roomTypeId ? "flex-start" : "flex-end"}>
                  {isAddingRoomType ? (
                    <>
                      <TextInput
                        placeholder="New room type name"
                        value={newRoomTypeName}
                        onChange={(e) => setNewRoomTypeName(e.currentTarget.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddRoomType();
                          }
                        }}
                        style={{ flex: 1 }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        leftSection={<IconPlus size={14} />}
                        onClick={handleAddRoomType}
                        loading={createRoomTypeMutation.isPending}
                        disabled={!newRoomTypeName.trim() || createRoomTypeMutation.isPending}
                      >
                        Add
                      </Button>
                      <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        leftSection={<IconX size={14} />}
                        onClick={() => {
                          // Pilihan sebelumnya dibiarkan utuh — jangan reset roomTypeId.
                          setIsAddingRoomType(false);
                          setNewRoomTypeName("");
                        }}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Controller
                        name="roomTypeId"
                        control={control}
                        render={({ field }) => (
                          <Select
                            placeholder="Select room type"
                            data={roomTypeOptions}
                            value={field.value || null}
                            onChange={(v) => field.onChange(v ?? "")}
                            style={{ flex: 1 }}
                            error={errors.roomTypeId?.message}
                          />
                        )}
                      />
                      <IfCan code="room_type.create">
                        <Button
                          type="button"
                          variant="subtle"
                          size="sm"
                          leftSection={<IconPlus size={14} />}
                          onClick={() => setIsAddingRoomType(true)}
                        >
                          New Room Type
                        </Button>
                      </IfCan>
                      <IfCan code="room_type.delete">
                        <Button
                          type="button"
                          variant="subtle"
                          color="red"
                          size="sm"
                          leftSection={<IconTrash size={14} />}
                          onClick={() => checkUsageAndDelete(selectedRoomTypeId)}
                          loading={isRoomTypeBusy}
                          disabled={!selectedRoomTypeId || isRoomTypeBusy}
                        >
                          Delete
                        </Button>
                      </IfCan>
                    </>
                  )}
                </Group>
              </Stack>

              <Controller
                name="order"
                control={control}
                render={({ field }) => (
                  <NumberInput
                    label="Display order"
                    description="Lower numbers appear first within the same room group."
                    placeholder="0"
                    min={0}
                    value={field.value}
                    onChange={(val) => field.onChange(typeof val === "number" ? val : 0)}
                    error={errors.order?.message}
                  />
                )}
              />
            </Stack>
          </Card>
        </Grid.Col>

        {/* KOLOM KANAN */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          {/* Group: Status */}
          <Card withBorder>
            <Stack gap="md">
              <Text fw={600}>Status</Text>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <Radio.Group value={field.value} onChange={field.onChange}>
                    <Stack gap="sm">
                      <Radio
                        value="published"
                        label="Published"
                        description="Visible in the SHOP menu on the website"
                      />
                      <Radio
                        value="draft"
                        label="Draft"
                        description="Hidden from the website until published"
                      />
                    </Stack>
                  </Radio.Group>
                )}
              />
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>
    </Container>
  );
}
