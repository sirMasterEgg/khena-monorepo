import { zodResolver } from "@hookform/resolvers/zod";
import type { CatalogueFileData, PageStatus } from "@khena/shared";
import {
  Badge,
  Button,
  Card,
  FileInput,
  Group,
  Image,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { IconExternalLink, IconFileTypePdf, IconUpload } from "@tabler/icons-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { errorMessage } from "@/presentation/lib/error-message";
import { hasFileType } from "@/presentation/lib/file-type";
import { isAppError } from "../../../application/shared/app-error";
import { type CatalogueFormData, catalogueSchema } from "./catalogueSchema";
import { formatFileSize, formatUpdatedAt } from "./format";
import { CATALOGUE_MAX_PDF_BYTES, CATALOGUE_TOO_LARGE_MESSAGE } from "./pagesUpload";

const NOT_PDF_MESSAGE = "File must be a PDF.";

/** Pesan umum upload tidak menyebut PDF atau 50 MB, jadi dua kasus ini diterjemahkan sendiri. */
export function catalogueErrorMessage(error: unknown): string {
  if (isAppError(error)) {
    if (error.code === "UNSUPPORTED_MEDIA_TYPE") return NOT_PDF_MESSAGE;
    if (error.code === "PAYLOAD_TOO_LARGE") return CATALOGUE_TOO_LARGE_MESSAGE;
  }
  return errorMessage(error);
}

interface CatalogueEditorProps {
  catalogue: CatalogueFileData | null;
  /** Status baris tersimpan; null kalau baris belum ada. */
  status: PageStatus | null;
  /** `file` = PDF baru yang belum diupload; null kalau file lama dipertahankan. */
  onSave: (edition: string, file: File | null) => void;
  onTogglePublish: () => void;
  isSaving?: boolean;
  isTogglingPublish?: boolean;
  canSave?: boolean;
}

export function CatalogueEditor({
  catalogue,
  status,
  onSave,
  onTogglePublish,
  isSaving = false,
  isTogglingPublish = false,
  canSave = true,
}: CatalogueEditorProps) {
  const [file, setFile] = useState<File | null>(null);
  const [notPdf, setNotPdf] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CatalogueFormData>({
    resolver: zodResolver(catalogueSchema),
    defaultValues: { edition: catalogue?.edition ?? "" },
  });

  const tooLarge = file && file.size > CATALOGUE_MAX_PDF_BYTES;
  const fileError = notPdf ? NOT_PDF_MESSAGE : tooLarge ? CATALOGUE_TOO_LARGE_MESSAGE : undefined;

  const handlePick = async (picked: File | null) => {
    setFile(picked);
    setNotPdf(picked !== null && !(await hasFileType(picked, ["application/pdf"])));
  };

  const onSubmit = (data: CatalogueFormData) => {
    if (fileError) return;
    onSave(data.edition, file);
  };

  return (
    <Stack gap="md">
      <Card withBorder>
        {catalogue ? (
          <Group justify="space-between" wrap="nowrap">
            <Group gap="sm" wrap="nowrap">
              {catalogue.thumbnailUrl ? (
                <Image
                  src={catalogue.thumbnailUrl}
                  alt="Catalogue cover"
                  w={64}
                  h={90}
                  fit="contain"
                />
              ) : (
                <IconFileTypePdf size={32} />
              )}
              <Stack gap={2}>
                <Group gap="xs">
                  <Text fw={600}>{catalogue.fileName}</Text>
                  {status && (
                    <Badge size="sm" variant="light" color={status === "draft" ? "gray" : "green"}>
                      {status === "draft" ? "Draft" : "Published"}
                    </Badge>
                  )}
                </Group>
                <Text size="sm" c="dimmed">
                  {formatFileSize(catalogue.sizeBytes)} · {catalogue.pageCount}{" "}
                  {catalogue.pageCount === 1 ? "page" : "pages"}
                </Text>
                <Text size="xs" c="dimmed">
                  {formatUpdatedAt(catalogue.updatedAt)}
                </Text>
              </Stack>
            </Group>
            <Button
              component="a"
              href={catalogue.fileUrl}
              target="_blank"
              rel="noreferrer"
              variant="default"
              leftSection={<IconExternalLink size={14} />}
            >
              Open
            </Button>
          </Group>
        ) : (
          <Text c="dimmed" ta="center" py="xl">
            No catalogue uploaded yet
          </Text>
        )}
      </Card>

      <Card withBorder>
        <Stack gap="md">
          <TextInput
            label="Edition"
            placeholder="2026 Edition"
            withAsterisk
            maxLength={100}
            {...register("edition")}
            error={errors.edition?.message}
          />
          <FileInput
            label="Catalogue PDF"
            description={catalogue ? "Leave empty to keep the current file" : undefined}
            placeholder="Choose PDF"
            accept="application/pdf"
            leftSection={<IconUpload size={16} />}
            clearable
            value={file}
            onChange={handlePick}
            error={fileError}
          />
        </Stack>
      </Card>

      <Group justify="flex-end">
        {canSave && status && (
          <Button
            type="button"
            variant="default"
            loading={isTogglingPublish}
            onClick={onTogglePublish}
          >
            {status === "published" ? "Unpublish" : "Publish"}
          </Button>
        )}
        {canSave && (
          <Button type="button" loading={isSaving} onClick={handleSubmit(onSubmit)}>
            Save changes
          </Button>
        )}
      </Group>
    </Stack>
  );
}
