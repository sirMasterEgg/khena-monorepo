import type {
  CreateDiscountRequest,
  DiscountDisplayStatus,
  DiscountDto,
  DiscountListItemDto,
  DiscountStatsDto,
  ListEnvelope,
  UpdateDiscountRequest,
} from "@khena/shared";

export interface DiscountListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: DiscountDisplayStatus;
}

export interface DiscountRepository {
  list(query: DiscountListQuery): Promise<ListEnvelope<DiscountListItemDto>>;
  stats(): Promise<DiscountStatsDto>;
  get(id: string): Promise<DiscountDto>;
  create(body: CreateDiscountRequest): Promise<DiscountDto>;
  update(id: string, body: UpdateDiscountRequest): Promise<DiscountDto>;
  remove(id: string): Promise<void>;
}
