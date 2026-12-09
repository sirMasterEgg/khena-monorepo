import type { AdminProductDetailDto } from "@khena/shared";
import {
  ActionIcon,
  Button,
  Card,
  FileInput,
  Group,
  Image,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { validateUploadFiles } from "../../../domain/catalog/variant-rules";
import { IfCan } from "../../components/RequirePermission";
import { useDeleteImage, useUpdateImage, useUploadImages } from "../../hooks/products";
import { notifyError, notifySuccess } from "../../lib/notify";

export function ImagesTab({ product }: { product: AdminProductDetailDto }) {
  const upload = useUploadImages();
  const update = useUpdateImage();
  const remove = useDeleteImage();
  const [files, setFiles] = useState<File[]>([]);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [altText, setAltText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function onUpload() {
    const invalid = validateUploadFiles(files);
    setProblem(invalid);
    if (invalid) return;
    try {
      await upload.mutateAsync({
        productId: product.id,
        input: { files, variantId: variantId ?? undefined, altText: altText || undefined },
      });
      notifySuccess("Gambar diunggah");
      setFiles([]);
      setAltText("");
    } catch (error) {
      notifyError(error);
    }
  }

  function confirmDelete(id: string) {
    modals.openConfirmModal({
      title: "Hapus gambar",
      children: <Text size="sm">Hapus gambar ini dari produk?</Text>,
      labels: { confirm: "Hapus", cancel: "Batal" },
      confirmProps: { color: "red" },
      onConfirm: async () => {
        try {
          await remove.mutateAsync(id);
          notifySuccess("Gambar dihapus");
        } catch (error) {
          notifyError(error);
        }
      },
    });
  }

  return (
    <Stack>
      <IfCan code="product.update">
        <Card withBorder>
          <Stack>
            <FileInput
              label="Unggah gambar"
              placeholder="Pilih file JPG, PNG, atau WebP"
              multiple
              accept="image/jpeg,image/png,image/webp"
              value={files}
              onChange={setFiles}
              clearable
              error={problem}
            />
            <Group align="flex-end">
              <Select
                label="Varian (opsional)"
                placeholder="Gambar umum produk"
                clearable
                data={product.variants.map((v) => ({ value: v.id, label: v.sku }))}
                value={variantId}
                onChange={setVariantId}
              />
              <TextInput
                label="Alt text"
                value={altText}
                onChange={(e) => setAltText(e.currentTarget.value)}
              />
              <Button onClick={onUpload} loading={upload.isPending}>
                Unggah
              </Button>
            </Group>
          </Stack>
        </Card>
      </IfCan>
      {product.images.length === 0 && <Text c="dimmed">Belum ada gambar.</Text>}
      <SimpleGrid cols={{ base: 2, md: 4 }}>
        {product.images.map((image) => (
          <Card key={image.id} withBorder p="xs" data-testid="product-image">
            <Image src={image.url} alt={image.altText ?? "Gambar produk"} h={140} fit="cover" />
            <Text size="xs" mt={4}>
              {image.altText ?? "Tanpa alt text"}
            </Text>
            <Text size="xs" c="dimmed">
              {product.variants.find((v) => v.id === image.variantId)?.sku ?? "Umum"} · urutan{" "}
              {image.sortOrder}
            </Text>
            <IfCan code="product.update">
              <Group mt={4} justify="space-between">
                <Button
                  variant="subtle"
                  size="compact-xs"
                  onClick={() =>
                    update.mutate({
                      id: image.id,
                      input: { sortOrder: Math.max(0, image.sortOrder - 1) },
                    })
                  }
                >
                  Naik
                </Button>
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label="Hapus gambar"
                  onClick={() => confirmDelete(image.id)}
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Group>
            </IfCan>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
