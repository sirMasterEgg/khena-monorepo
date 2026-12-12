import type { FolderDto, MediaFileDto, MediaType } from "@khena/shared";
import {
  Button,
  Card,
  Container,
  Group,
  Loader,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconFolderPlus, IconPhoto, IconSearch, IconUpload } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { getMediaDownloadUrl } from "@/application/media/media.use-cases";
import { container } from "@/container";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import {
  useCreateFolder,
  useDeleteFolder,
  useDeleteMediaFile,
  useMediaBrowse,
  useRenameFolder,
  useUpdateMediaFile,
  useUploadMedia,
} from "@/presentation/hooks/media";
import { useFilterParams } from "@/presentation/hooks/useFilterParams";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { usePermissions } from "@/presentation/hooks/usePermissions";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { FolderCard } from "./FolderCard";
import { MediaBreadcrumb } from "./MediaBreadcrumb";
import { MediaCard } from "./MediaCard";
import { MediaDetailModal } from "./MediaDetailModal";
import { NewFolderModal } from "./NewFolderModal";
import { RenameFolderModal } from "./RenameFolderModal";

/** "all" = kirim query param `type` sama sekali tidak ada. */
type FileTypeFilter = MediaType | "all";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name-az", label: "Name A–Z" },
];
const SORT_VALUES = SORT_OPTIONS.map((o) => o.value);
type SortValue = "newest" | "oldest" | "name-az";

const FILE_TYPE_VALUES: FileTypeFilter[] = ["all", "image", "video", "audio", "document"];

/** Jeda sebelum ketikan di kolom search dikirim ke server. */
const SEARCH_DEBOUNCE_MS = 400;

/** Batas file multipart di backend (MEDIA_MAX_MULTIPART_UPLOAD_BYTES). */
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

/** "/produk/sofa" -> "/produk"; "/produk" -> "/". */
function parentPathOf(path: string) {
  const segments = path.split("/").filter(Boolean);
  segments.pop();
  return `/${segments.join("/")}`;
}

export function MediaLibrary() {
  usePageTitle("Media Library");

  const [filters, setFilters] = useFilterParams({
    path: "/",
    q: "",
    type: "all",
    sort: "newest",
  });

  // Aturan 2.5 — path dari URL harus diawali "/".
  const currentPath = filters.path.startsWith("/") ? filters.path : "/";
  const fileTypeFilter: FileTypeFilter = FILE_TYPE_VALUES.includes(filters.type as FileTypeFilter)
    ? (filters.type as FileTypeFilter)
    : "all";
  const sortBy: string = SORT_VALUES.includes(filters.sort) ? filters.sort : "newest";

  // Resep search dari Batch 0.4 — input tetap state lokal supaya ketikan responsif,
  // ditulis ke URL setelah debounce.
  const [search, setSearch] = useState(filters.q);
  const [debouncedSearch] = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    if (debouncedSearch !== filters.q) {
      setFilters({ q: debouncedSearch }, { replace: true });
    }
  }, [debouncedSearch, filters.q, setFilters]);
  useEffect(() => {
    setSearch(filters.q);
  }, [filters.q]);

  const [detailFileId, setDetailFileId] = useState<string | null>(null);
  const [newFolderOpened, setNewFolderOpened] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FolderDto | null>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError, error } = useMediaBrowse(currentPath, {
    search: filters.q || undefined,
    type: fileTypeFilter === "all" ? undefined : fileTypeFilter,
    sort: sortBy as SortValue,
  });

  // Backend hanya menampilkan file `ready`; filter ini sekadar pengaman untuk upload yang belum selesai.
  const files = (data?.files ?? []).filter((f) => f.status === "ready");

  // Search berlaku di SEMUA folder (contract.md bagian 7), jadi daftar folder
  // milik path aktif tidak relevan lagi saat sedang mencari.
  const isSearching = filters.q.trim().length > 0;
  const folders = isSearching ? [] : (data?.folders ?? []);

  // Modal detail dibaca ulang dari hasil query supaya ikut ter-update setelah
  // PATCH dan otomatis tertutup kalau file-nya terhapus.
  const detailFile = files.find((f) => f.id === detailFileId) ?? null;

  // ----- Mutations -----

  const { can } = usePermissions();
  const canUpdate = can("media.update");
  const canDelete = can("media.delete");

  const createFolderMutation = useCreateFolder();
  const renameFolderMutation = useRenameFolder();
  const deleteFolderMutation = useDeleteFolder();
  const deleteFileMutation = useDeleteMediaFile();
  const altTextMutation = useUpdateMediaFile();
  const uploadMutation = useUploadMedia();

  const createFolder = (name: string) =>
    createFolderMutation.mutate(
      { name, parentPath: currentPath },
      {
        onSuccess: () => {
          notify.success("Folder created");
          setNewFolderOpened(false);
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );

  const renameFolder = (folder: FolderDto, name: string) =>
    renameFolderMutation.mutate(
      { id: folder.id, name },
      {
        onSuccess: () => {
          notify.success("Folder di-rename");
          setRenameTarget(null);
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );

  const deleteFolder = (folder: FolderDto) =>
    deleteFolderMutation.mutate(folder.id, {
      onSuccess: () => {
        notify.success("Folder deleted");
        // Kalau yang terhapus adalah folder aktif (atau induknya), path sekarang
        // sudah tidak ada — mundur ke induk folder tersebut.
        if (currentPath === folder.path || currentPath.startsWith(`${folder.path}/`)) {
          setFilters({ path: parentPathOf(folder.path) });
        }
      },
      onError: (err) => notify.error(errorMessage(err)),
    });

  const deleteFile = (id: string) =>
    deleteFileMutation.mutate(id, {
      onSuccess: () => {
        notify.success("File deleted");
        if (detailFileId === id) setDetailFileId(null);
      },
      onError: (err) => notify.error(errorMessage(err)),
    });

  // `folderId` sengaja TIDAK dikirim — kalau ikut terkirim file akan berpindah folder.
  const saveAltText = (id: string, altText: string) =>
    altTextMutation.mutate(
      { id, altText },
      {
        onSuccess: () => notify.success("Alt text saved"),
        onError: (err) => notify.error(errorMessage(err)),
      },
    );

  /** Upload berurutan: file besar lewat multipart (progress ditampilkan di tombol lewat notifikasi). */
  const uploadFiles = async (selected: File[]) => {
    let uploaded = 0;
    for (const file of selected) {
      try {
        await uploadMutation.mutateAsync({
          file,
          path: currentPath,
          onProgress: (percent) => {
            // Hanya file besar (multipart) yang melapor per part; file kecil langsung selesai.
            if (percent < 100) {
              notifications.show({
                id: "media-upload-progress",
                loading: true,
                autoClose: false,
                title: "Uploading",
                message: `${file.name} (${percent}%)`,
              });
            }
          },
        });
        notifications.hide("media-upload-progress");
        uploaded += 1;
      } catch (err) {
        notifications.hide("media-upload-progress");
        notify.error(errorMessage(err));
      }
    }
    if (uploaded > 0) notify.success(`${uploaded} file uploaded`);
  };

  // ----- Handlers -----

  const confirmDeleteFolder = (folder: FolderDto) => {
    modals.openConfirmModal({
      title: "Delete folder",
      children: (
        <Text size="sm">
          Hapus folder <strong>{folder.name}</strong>? Seluruh subfolder dan file di dalamnya ikut
          terhapus. Tindakan ini tidak bisa dibatalkan.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () => deleteFolder(folder),
    });
  };

  const confirmDeleteFile = (id: string, name: string) => {
    modals.openConfirmModal({
      title: "Delete file",
      children: (
        <Text size="sm">
          Hapus <strong>{name}</strong>? Tindakan ini tidak bisa dibatalkan.
        </Text>
      ),
      labels: { confirm: "Delete", cancel: "Cancel" },
      confirmProps: { color: "red" },
      onConfirm: () => deleteFile(id),
    });
  };

  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    notify.success("URL disalin");
  };

  const downloadFile = (file: MediaFileDto) => {
    // Endpoint download mengirim `content-disposition: attachment`, jadi cukup
    // diarahkan lewat anchor — tidak perlu mengambil blob sendiri.
    const link = document.createElement("a");
    link.href = getMediaDownloadUrl(container.media, file.id);
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    const selected = Array.from(fileList ?? []);
    // Reset value supaya file yang sama bisa dipilih lagi setelah ini.
    if (uploadInputRef.current) uploadInputRef.current.value = "";
    if (selected.length === 0) return;

    const tooBig = selected.filter((f) => f.size > MAX_UPLOAD_BYTES);
    const accepted = selected.filter((f) => f.size <= MAX_UPLOAD_BYTES);

    if (tooBig.length > 0) {
      notify.error(`File terlalu besar, maksimal 500 MB: ${tooBig.map((f) => f.name).join(", ")}`);
    }
    // Sebagian file kebesaran tidak membatalkan sisanya.
    if (accepted.length > 0) void uploadFiles(accepted);
  };

  // ----- Derived display -----

  const currentFolderName = currentPath.split("/").filter(Boolean).pop() ?? "Media Library";

  const subtitle = isSearching
    ? `Search results for "${filters.q}" in all folders`
    : `${files.length} files · ${folders.length} folders`;

  return (
    <Container size="xl">
      <PageHeader
        title={currentFolderName}
        subtitle={subtitle}
        actions={
          <Group gap="sm">
            <IfCan code="media.create">
              <Button
                variant="default"
                leftSection={<IconFolderPlus size={16} />}
                onClick={() => setNewFolderOpened(true)}
              >
                New folder
              </Button>
              <Button
                leftSection={<IconUpload size={16} />}
                loading={uploadMutation.isPending}
                onClick={() => uploadInputRef.current?.click()}
              >
                Upload New
              </Button>
            </IfCan>
          </Group>
        }
      />

      <input
        ref={uploadInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => handleFilesSelected(e.currentTarget.files)}
      />

      <MediaBreadcrumb currentPath={currentPath} onNavigate={(path) => setFilters({ path })} />

      {/* Toolbar */}
      <Card withBorder mb="md">
        <Group>
          <TextInput
            placeholder="Search Media..."
            leftSection={<IconSearch size={16} />}
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
            style={{ flex: 1, minWidth: 200 }}
          />
          <Select
            data={[
              { value: "all", label: "All File Types" },
              { value: "image", label: "Image" },
              { value: "video", label: "Video" },
              { value: "audio", label: "Audio" },
              { value: "document", label: "Document" },
            ]}
            value={fileTypeFilter}
            onChange={(val) => setFilters({ type: (val as FileTypeFilter) ?? "all" })}
            allowDeselect={false}
            w={160}
          />
          <Select
            data={SORT_OPTIONS}
            value={sortBy}
            onChange={(val) => setFilters({ sort: val ?? "newest" })}
            allowDeselect={false}
            w={170}
            style={{ marginLeft: "auto" }}
            leftSection={<Text size="xs">Sort by:</Text>}
            leftSectionWidth={64}
          />
        </Group>
      </Card>

      {/* Konten */}
      {isLoading ? (
        <Group justify="center" py="xl">
          <Loader size="sm" />
        </Group>
      ) : isError ? (
        <Text c="red" size="sm" ta="center" py="xl">
          {errorMessage(error)}
        </Text>
      ) : (
        <Stack gap="lg">
          {/* Folders */}
          {folders.length > 0 && (
            <Stack gap="sm">
              <Text fw={600}>Folders ({folders.length})</Text>
              <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
                {folders.map((folder) => (
                  <FolderCard
                    key={folder.id}
                    folder={folder}
                    onOpen={() => setFilters({ path: folder.path })}
                    onRename={canUpdate ? () => setRenameTarget(folder) : undefined}
                    onDelete={canDelete ? () => confirmDeleteFolder(folder) : undefined}
                  />
                ))}
              </SimpleGrid>
            </Stack>
          )}

          {/* Files */}
          {files.length === 0 ? (
            <Stack align="center" gap="xs" py="xl">
              <IconPhoto size={48} color="var(--mantine-color-gray-5)" />
              <Text fw={500}>No files</Text>
              <Text size="sm" c="dimmed">
                Upload a file to get started.
              </Text>
            </Stack>
          ) : (
            <Stack gap="sm">
              <Text fw={600}>Files ({files.length})</Text>
              <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
                {files.map((file) => (
                  <MediaCard
                    key={file.id}
                    file={file}
                    onOpenDetail={() => setDetailFileId(file.id)}
                    onCopyUrl={() => copyUrl(file.url)}
                    onDownload={() => downloadFile(file)}
                    onDelete={canDelete ? () => confirmDeleteFile(file.id, file.name) : undefined}
                  />
                ))}
              </SimpleGrid>
            </Stack>
          )}
        </Stack>
      )}

      {/* Modals */}
      <MediaDetailModal
        file={detailFile}
        folderPath={isSearching ? "—" : currentPath}
        onClose={() => setDetailFileId(null)}
        onSaveAltText={canUpdate ? saveAltText : undefined}
        onCopyUrl={copyUrl}
        onDownload={downloadFile}
        onDelete={
          canDelete ? (id) => confirmDeleteFile(id, detailFile?.name ?? "file ini") : undefined
        }
      />
      <NewFolderModal
        opened={newFolderOpened}
        parentPath={currentPath}
        loading={createFolderMutation.isPending}
        onClose={() => setNewFolderOpened(false)}
        onCreate={createFolder}
      />
      <RenameFolderModal
        folder={renameTarget}
        loading={renameFolderMutation.isPending}
        onClose={() => setRenameTarget(null)}
        onRename={(name) => {
          if (renameTarget) {
            renameFolder(renameTarget, name);
          }
        }}
      />
    </Container>
  );
}
