import type { PageStatus } from "../enums";
import type { AuditDto } from "./access";
import type { AnyPageContent } from "./page-content";

/**
 * Section CMS untuk admin. `data` mengikuti `PageContentMap`; semua gambar/file sudah berupa URL
 * publik (penanda `storage:` di database diganti saat dibaca).
 */
export interface PageDto extends AuditDto {
  id: string;
  page: string;
  section: string;
  status: PageStatus;
  data: AnyPageContent;
}

/** Section CMS untuk storefront: hanya yang `published`. */
export interface PublicPageDto {
  id: string;
  page: string;
  section: string;
  data: AnyPageContent;
}
