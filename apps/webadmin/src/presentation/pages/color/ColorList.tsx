import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Card,
  Center,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPlus, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { FinishColorView, FinishWithColorsView } from "@/application/catalog/color.use-cases";
import { isAppError } from "@/application/shared/app-error";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import {
  useCreateFinish,
  useDeleteColor,
  useDeleteFinish,
  useFinishesWithColors,
} from "@/presentation/hooks/colors";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { BRAND_COLOR } from "@/presentation/lib/constants";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { ColorEditorModal } from "./ColorEditorModal";
import { type FinishFormData, finishSchema } from "./finishSchema";
import { MaterialTypeCard } from "./MaterialTypeCard";

export function ColorList() {
  usePageTitle("Color");

  const [isAdding, setIsAdding] = useState(false);
  const [modalOpened, setModalOpened] = useState(false);
  const [editingColor, setEditingColor] = useState<FinishColorView | undefined>();
  const [editingFinishId, setEditingFinishId] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useFinishesWithColors();

  const finishes = data?.finishes ?? [];
  const unassigned = data?.unassigned ?? [];

  // Grup "Brand" bawaan — read-only, tidak datang dari API. Bentuknya dipetakan
  // ke FinishWithColors supaya bisa dirender oleh MaterialTypeCard yang sama.
  const brandFinish: FinishWithColorsView = {
    id: "brand-locked",
    name: BRAND_COLOR.name,
    colors: BRAND_COLOR.colors.map((c) => ({
      id: c.id,
      name: c.name,
      hexCode: c.hex,
      swatchPhoto: null,
      notes: null,
    })),
  };

  const {
    register: registerFinish,
    handleSubmit: handleFinishSubmit,
    reset: resetFinishForm,
    setError: setFinishError,
    formState: { errors: finishErrors },
  } = useForm<FinishFormData>({
    resolver: zodResolver(finishSchema),
    defaultValues: { name: "" },
  });

  const closeAddFinish = () => {
    setIsAdding(false);
    resetFinishForm({ name: "" });
  };

  const createFinishMutation = useCreateFinish();
  const { can } = usePermissions();
  const canCreateColor = can("color.create");
  const canDeleteFinish = can("finish.delete");

  const submitFinish = handleFinishSubmit(({ name }) => {
    // Cek duplikat di client dulu: backend membalas 400 CONFLICT untuk nama
    // yang sama, tapi menahannya di sini berarti user dapat jawaban instan
    // dan tidak ada request sia-sia.
    const duplicate = finishes.find((f) => f.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) {
      setFinishError("name", {
        message: `Material type "${duplicate.name}" already exists`,
      });
      return;
    }
    createFinishMutation.mutate(name, {
      onSuccess: () => {
        notify.success("Material type created");
        closeAddFinish();
      },
      onError: (err) => {
        // Tampilkan INLINE di field kalau errornya soal isi field (duplikat atau validasi backend).
        if (isAppError(err) && (err.code === "CONFLICT" || err.code === "VALIDATION_ERROR")) {
          setFinishError("name", { message: errorMessage(err) });
          return;
        }
        notify.error(errorMessage(err));
      },
    });
  });

  const deleteFinishMutation = useDeleteFinish();
  const deleteColorMutation = useDeleteColor();

  const confirmDeleteFinish = (finish: FinishWithColorsView) => {
    modals.openConfirmModal({
      title: "Delete material type",
      children: (
        <Text size="sm">
          Delete <strong>{finish.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteFinishMutation.mutate(finish.id, {
          onSuccess: () => notify.success("Material type deleted"),
          // Mis. "finish is in use": user perlu tahu kenapa gagal.
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  const confirmDeleteColor = (color: FinishColorView) => {
    modals.openConfirmModal({
      title: "Delete color",
      children: (
        <Text size="sm">
          Delete <strong>{color.name}</strong>? This action cannot be undone.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () =>
        deleteColorMutation.mutate(color.id, {
          onSuccess: () => notify.success("Color deleted"),
          onError: (err) => notify.error(errorMessage(err)),
        }),
    });
  };

  // `finishId` null = color tanpa material type.
  const openColorModal = (finishId: string | null, color?: FinishColorView) => {
    setEditingFinishId(finishId);
    setEditingColor(color);
    setModalOpened(true);
  };

  // Handler kosong = tombolnya tidak dirender di kartu.
  const editColor = can("color.update") ? openColorModal : undefined;
  const deleteColor = can("color.delete") ? confirmDeleteColor : undefined;

  return (
    <Container size="xl">
      <PageHeader
        title="Color"
        subtitle="Manage brand and material colors used across products."
        actions={
          <IfCan code="finish.create">
            <Button leftSection={<IconPlus size={16} />} onClick={() => setIsAdding(true)}>
              Add material type
            </Button>
          </IfCan>
        }
      />

      {isAdding && (
        <Card withBorder mb="md">
          <form onSubmit={submitFinish} noValidate>
            <Stack gap="md">
              <Text fw={500} size="sm">
                New material type
              </Text>
              <Group align="flex-start">
                <TextInput
                  placeholder="Material type name"
                  {...registerFinish("name")}
                  error={finishErrors.name?.message}
                  style={{ flex: 1 }}
                />
                <Button
                  type="submit"
                  size="sm"
                  loading={createFinishMutation.isPending}
                  disabled={createFinishMutation.isPending}
                >
                  Add
                </Button>
                {/* type="button" WAJIB — tanpa itu tombol ikut men-submit form. */}
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  leftSection={<IconX size={14} />}
                  onClick={closeAddFinish}
                >
                  Cancel
                </Button>
              </Group>
            </Stack>
          </form>
        </Card>
      )}

      {/* Grup Brand terkunci selalu di atas, terlepas dari data API. */}
      <MaterialTypeCard finish={brandFinish} locked />

      {isLoading ? (
        <Center py="xl">
          <Loader />
        </Center>
      ) : isError ? (
        <Text c="red" ta="center" py="xl">
          {errorMessage(error)}
        </Text>
      ) : finishes.length === 0 ? (
        <Card withBorder>
          <Text c="dimmed" ta="center" py="xl">
            No material types yet. Click "Add material type" to get started.
          </Text>
        </Card>
      ) : (
        // Urutan mengikuti server apa adanya, supaya konsisten setelah refresh.
        finishes.map((finish) => (
          <MaterialTypeCard
            key={finish.id}
            finish={finish}
            onAddColor={canCreateColor ? () => openColorModal(finish.id) : undefined}
            onEditColor={editColor && ((color) => editColor(finish.id, color))}
            onDeleteColor={deleteColor}
            onDeleteFinish={canDeleteFinish ? () => confirmDeleteFinish(finish) : undefined}
          />
        ))
      )}

      {unassigned.length > 0 && (
        <MaterialTypeCard
          finish={{ id: "no-finish", name: "No material type", colors: unassigned }}
          hideActions
          onEditColor={editColor && ((color) => editColor(null, color))}
          onDeleteColor={deleteColor}
        />
      )}

      <ColorEditorModal
        opened={modalOpened}
        initial={editingColor}
        // Diteruskan lengkap dengan `colors` — modal memerlukannya untuk
        // mencegah nama color duplikat dalam satu material type.
        finishes={finishes}
        finishId={editingFinishId}
        onClose={() => setModalOpened(false)}
        // Bersihkan state SETELAH animasi tutup selesai. Kalau di-reset
        // sinkron di onClose, judul & preview berkedip ke state kosong
        // selagi modal masih terlihat.
        onExited={() => {
          setEditingColor(undefined);
          setEditingFinishId(null);
        }}
      />
    </Container>
  );
}
