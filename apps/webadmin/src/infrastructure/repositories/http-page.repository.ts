import type { MultipartPartDto, PageDto } from "@khena/shared";
import type { PageRepository, SavePageInput } from "../../application/ports/page-repository.port";
import { getData, sendData, UPLOAD_TIMEOUT_MS } from "../http/api-client";

/** Multipart: `data` = string JSON; tiap file memakai nama field yang dirujuk `@file:<nama>`. */
function buildFormData(input: SavePageInput): FormData {
  const form = new FormData();
  if (input.page !== undefined) form.append("page", input.page);
  if (input.section !== undefined) form.append("section", input.section);
  if (input.status !== undefined) form.append("status", input.status);
  if (input.data !== undefined) form.append("data", JSON.stringify(input.data));
  for (const part of input.files ?? []) form.append(part.key, part.file);
  return form;
}

function uploadConfig(input: SavePageInput) {
  return input.files?.length ? { timeout: UPLOAD_TIMEOUT_MS } : undefined;
}

export class HttpPageRepository implements PageRepository {
  list(page?: string, section?: string) {
    return getData<PageDto[]>("/admin/pages", { page, section });
  }
  create(input: SavePageInput & { page: string; section: string }) {
    return sendData<PageDto>("post", "/admin/pages", buildFormData(input), uploadConfig(input));
  }
  update(id: string, input: SavePageInput) {
    const url = `/admin/pages/${id}`;
    return sendData<PageDto>("patch", url, buildFormData(input), uploadConfig(input));
  }

  initUpload(input: { page: string; section: string; mimeType: string; sizeBytes: number }) {
    return sendData<{ uploadId: string; partSize: number }>("post", "/admin/pages/uploads", input);
  }
  uploadPart(uploadId: string, partNumber: number, bytes: Uint8Array<ArrayBuffer>) {
    const form = new FormData();
    form.append("partNumber", String(partNumber));
    form.append("chunk", new Blob([bytes]), "chunk");
    const url = `/admin/pages/uploads/${uploadId}/parts`;
    return sendData<MultipartPartDto>("post", url, form, { timeout: UPLOAD_TIMEOUT_MS });
  }
  async completeUpload(uploadId: string, parts: MultipartPartDto[]) {
    const url = `/admin/pages/uploads/${uploadId}/complete`;
    await sendData<{ id: string }>("post", url, { parts }, { timeout: UPLOAD_TIMEOUT_MS });
  }
  async abortUpload(uploadId: string) {
    await sendData<{ id: string }>("delete", `/admin/pages/uploads/${uploadId}`);
  }
}
