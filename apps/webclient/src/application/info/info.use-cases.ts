import type { CareerDetail, CareerSummary } from "../../domain/entities/career";
import type {
  AssemblyManual,
  CatalogueFile,
  ContractProject,
  QaItem,
  QaPageKey,
} from "../../domain/entities/info-content";
import type {
  CareerDetailRepository,
  CareerListRepository,
  InfoContentRepository,
} from "../ports/info-repositories.port";
import type {
  CareerApplication,
  CareerApplicationService,
  CatalogueLeadSubmission,
  InquiryService,
  InquirySubmission,
  LeadService,
} from "../ports/public-forms.port";

export function getQaItems(repo: InfoContentRepository, page: QaPageKey): Promise<QaItem[]> {
  return repo.getQaItems(page);
}

export function getAssemblyManuals(repo: InfoContentRepository): Promise<AssemblyManual[]> {
  return repo.getManuals();
}

export function getContractProjects(repo: InfoContentRepository): Promise<ContractProject[]> {
  return repo.getContractProjects();
}

export function getCatalogue(repo: InfoContentRepository): Promise<CatalogueFile | null> {
  return repo.getCatalogue();
}

/** Limit besar supaya semua lowongan muat di satu halaman tanpa paginasi. */
const CAREER_LIST_LIMIT = 48;

/**
 * Sengaja melempar: halaman yang menangkap, supaya bisa membedakan "lowongan gagal dimuat"
 * dari "belum ada lowongan". Endpoint publik hanya mengirim lowongan `open`.
 */
export async function getOpenCareers(repo: CareerListRepository): Promise<CareerSummary[]> {
  return (await repo.list({ page: 1, limit: CAREER_LIST_LIMIT })).items;
}

export function getCareerDetail(
  repo: CareerDetailRepository,
  slug: string,
  signal?: AbortSignal,
): Promise<CareerDetail> {
  return repo.getByIdOrSlug(slug, signal);
}

export function applyForJob(
  service: CareerApplicationService,
  application: CareerApplication,
  captchaToken: string,
): Promise<void> {
  return service.submit(application, captchaToken);
}

export function sendInquiry(
  service: InquiryService,
  inquiry: InquirySubmission,
  captchaToken: string,
): Promise<void> {
  return service.submit(inquiry, captchaToken);
}

export function requestCatalogue(
  service: LeadService,
  lead: CatalogueLeadSubmission,
  captchaToken: string,
): Promise<void> {
  return service.submit(lead, captchaToken);
}
