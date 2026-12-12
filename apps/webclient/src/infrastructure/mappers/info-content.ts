import type { PublicPageDto } from "@khena/shared";
import type {
  AssemblyManual,
  CatalogueFile,
  ContractProject,
  QaItem,
} from "../../domain/entities/info-content";

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Isi array `key` pada section `section`; bentuk yang tidak dikenal dianggap kosong. */
function rowsOf(rows: PublicPageDto[], section: string, key: string): Raw[] {
  const data: unknown = rows.find((row) => row.section === section)?.data;
  if (!isRecord(data)) return [];
  const list = data[key];
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

/** `faq`/`care`/`shipping`/`returns`, section `items`: bentuknya identik. */
export function toQaItems(rows: PublicPageDto[]): QaItem[] {
  return rowsOf(rows, "items", "items")
    .filter((item) => str(item.question) !== "")
    .map((item) => ({
      id: str(item.id),
      question: str(item.question),
      answer: str(item.answer),
      category: str(item.category),
      updatedAt: str(item.updatedAt),
    }));
}

/** `assembly`, section `manuals`. Tanpa `fileUrl` barisnya tidak bisa dipakai, jadi dibuang. */
export function toAssemblyManuals(rows: PublicPageDto[]): AssemblyManual[] {
  return rowsOf(rows, "manuals", "manuals")
    .filter((manual) => str(manual.fileUrl) !== "")
    .map((manual) => ({
      id: str(manual.id),
      fileUrl: str(manual.fileUrl),
      fileName: str(manual.fileName),
      fileSize: str(manual.fileSize),
      productSku: str(manual.productSku),
      productName: str(manual.productName),
      updatedAt: str(manual.updatedAt),
    }));
}

/** `catalogue`, section `file`. Tanpa `fileUrl` katalognya dianggap belum ada. */
export function toCatalogueFile(rows: PublicPageDto[]): CatalogueFile | null {
  const data: unknown = rows.find((row) => row.section === "file")?.data;
  if (!isRecord(data) || str(data.fileUrl) === "") return null;
  return {
    edition: str(data.edition),
    fileUrl: str(data.fileUrl),
    fileName: str(data.fileName),
    sizeBytes: num(data.sizeBytes),
    pageCount: num(data.pageCount),
    thumbnailUrl: str(data.thumbnailUrl),
  };
}

/**
 * `contract`, section `projects`. Status di dalam array berbeda dari status baris `pages`
 * (sudah disaring backend): proyek draft di dalam baris published harus disaring di sini.
 */
export function toContractProjects(rows: PublicPageDto[]): ContractProject[] {
  return rowsOf(rows, "projects", "projects")
    .filter((project) => project.status === "published")
    .map((project) => ({
      id: str(project.id),
      field: str(project.field),
      description: str(project.description),
      updatedAt: str(project.updatedAt),
    }));
}
