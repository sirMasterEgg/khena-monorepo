import type {
  FolderDto,
  MediaBrowseDto,
  MediaFileDto,
  MultipartInitDto,
  MultipartPartDto,
} from "@khena/shared";
import type {
  MediaBrowseQuery,
  MediaBrowseResult,
  MediaFileUpdate,
  MediaRepository,
  UploadSource,
} from "../../application/ports/media-repository.port";
import { env } from "../config/env";
import { getData, getEnvelope, sendData, UPLOAD_TIMEOUT_MS } from "../http/api-client";

/** Path folder dipakai sebagai segmen URL: tiap segmen di-encode sendiri supaya "/" tetap pemisah. */
function toPathSegments(path: string): string {
  return path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
}

export class HttpMediaRepository implements MediaRepository {
  async browse(path: string, query: MediaBrowseQuery): Promise<MediaBrowseResult> {
    const segments = toPathSegments(path);
    const envelope = await getEnvelope<MediaBrowseDto>(
      segments ? `/admin/media/${segments}` : "/admin/media",
      query,
    );
    return {
      ...envelope.data,
      totalFiles: envelope.meta.total,
      totalPages: envelope.meta.totalPages,
    };
  }

  getFile(id: string) {
    return getData<MediaFileDto>(`/admin/media/files/${id}`);
  }

  createFolder(input: { name: string; parentPath: string }) {
    return sendData<FolderDto>("post", "/admin/media/folder", input);
  }

  renameFolder(id: string, name: string) {
    return sendData<FolderDto>("put", `/admin/media/folder/${id}`, { name });
  }

  async removeFolder(id: string) {
    await sendData<{ id: string }>("delete", `/admin/media/folder/${id}`);
  }

  updateFile(id: string, input: MediaFileUpdate) {
    return sendData<MediaFileDto>("patch", `/admin/media/files/${id}`, input);
  }

  async removeFile(id: string) {
    await sendData<{ id: string }>("delete", `/admin/media/files/${id}`);
  }

  async uploadDirect(source: UploadSource, path: string) {
    const form = new FormData();
    form.append(
      "file",
      new Blob([await source.slice(0, source.size)], { type: source.type }),
      source.name,
    );
    form.append("path", path);
    return sendData<MediaFileDto>("post", "/admin/media/upload-direct", form, {
      timeout: UPLOAD_TIMEOUT_MS,
    });
  }

  multipartInit(source: UploadSource, path: string) {
    return sendData<MultipartInitDto>("post", "/admin/media/upload-multipart/init", {
      fileName: source.name,
      mimeType: source.type || "application/octet-stream",
      sizeBytes: source.size,
      path,
    });
  }

  multipartPart(mediaId: string, partNumber: number, bytes: Uint8Array<ArrayBuffer>) {
    const form = new FormData();
    form.append("mediaId", mediaId);
    form.append("partNumber", String(partNumber));
    form.append("chunk", new Blob([bytes]), "chunk");
    return sendData<MultipartPartDto>("post", "/admin/media/upload-multipart/part", form, {
      timeout: UPLOAD_TIMEOUT_MS,
    });
  }

  multipartComplete(mediaId: string, parts: MultipartPartDto[]) {
    return sendData<MediaFileDto>(
      "post",
      "/admin/media/upload-multipart/complete",
      { mediaId, parts },
      {
        timeout: UPLOAD_TIMEOUT_MS,
      },
    );
  }

  async multipartAbort(mediaId: string) {
    await sendData<{ id: string }>("post", "/admin/media/upload-multipart/abort", { mediaId });
  }

  downloadUrl(id: string) {
    return `${env.apiBaseUrl}/api/admin/media/files/${id}/download`;
  }
}
