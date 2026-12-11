import type { PageDto } from "@khena/shared";
import type { PageRepository, SavePageInput } from "../../application/ports/page-repository.port";
import { getData, sendData } from "../http/api-client";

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

/** Upload PDF katalog bisa 50 MB: batas 20 detik bawaan client terlalu pendek. */
function uploadConfig(input: SavePageInput) {
  return input.files?.length ? { timeout: 300_000 } : undefined;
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
}
