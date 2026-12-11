import type { PublicJobDetailDto, PublicJobListItemDto, PublicPageDto } from "@khena/shared";
import type {
  CareerDetailRepository,
  CareerListPage,
  CareerListQuery,
  CareerListRepository,
  InfoContentRepository,
} from "../../application/ports/info-repositories.port";
import type { CareerDetail } from "../../domain/entities/career";
import type {
  AssemblyManual,
  CatalogueFile,
  ContractProject,
  QaItem,
  QaPageKey,
} from "../../domain/entities/info-content";
import type { HttpClient } from "../http/http-client";
import type { ServerHttp } from "../http/server-fetch";
import {
  toAssemblyManuals,
  toCatalogueFile,
  toContractProjects,
  toQaItems,
} from "../mappers/info-content";

const REVALIDATE_SECONDS = 300;

export class HttpInfoContentRepository implements InfoContentRepository {
  constructor(private readonly http: ServerHttp) {}

  /** Konten CMS bukan data kritis: gagal berarti halaman tampil dengan empty state. */
  private async rows(page: string, section: string): Promise<PublicPageDto[]> {
    try {
      const result = await this.http.getList<PublicPageDto>("/pages", {
        query: { page, section },
        revalidateSeconds: REVALIDATE_SECONDS,
        tags: [`pages:${page}`],
      });
      return result.data;
    } catch (error) {
      console.error(`[info-content] gagal memuat "${page}/${section}"`, error);
      return [];
    }
  }

  async getQaItems(page: QaPageKey): Promise<QaItem[]> {
    return toQaItems(await this.rows(page, "items"));
  }

  async getManuals(): Promise<AssemblyManual[]> {
    return toAssemblyManuals(await this.rows("assembly", "manuals"));
  }

  async getContractProjects(): Promise<ContractProject[]> {
    return toContractProjects(await this.rows("contract", "projects"));
  }

  async getCatalogue(): Promise<CatalogueFile | null> {
    return toCatalogueFile(await this.rows("catalogue", "file"));
  }
}

export class HttpCareerListRepository implements CareerListRepository {
  constructor(private readonly http: ServerHttp) {}

  async list(query: CareerListQuery): Promise<CareerListPage> {
    const result = await this.http.getList<PublicJobListItemDto>("/careers", {
      query: { page: query.page ?? 1, limit: query.limit ?? 48 },
      revalidateSeconds: REVALIDATE_SECONDS,
      tags: ["careers"],
    });
    return {
      items: result.data.map((job) => ({
        id: job.id,
        slug: job.slug,
        positionTitle: job.positionTitle,
        employmentType: job.employmentType.name,
        department: job.department.name,
        location: job.location,
      })),
      meta: result.meta,
    };
  }
}

export class HttpCareerDetailRepository implements CareerDetailRepository {
  constructor(private readonly http: HttpClient) {}

  async getByIdOrSlug(idOrSlug: string, signal?: AbortSignal): Promise<CareerDetail> {
    const job = await this.http.getData<PublicJobDetailDto>(
      `/careers/${encodeURIComponent(idOrSlug)}`,
      undefined,
      signal,
    );
    return {
      id: job.id,
      slug: job.slug,
      positionTitle: job.positionTitle,
      employmentType: job.employmentType.name,
      department: job.department.name,
      location: job.location,
      roleDescription: job.roleDescription,
      requirements: job.requirements,
      benefits: job.benefits ?? undefined,
    };
  }
}
