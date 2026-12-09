export interface PageQuery {
  page: number; // mulai dari 1
  limit: number; // 1..100
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export function offsetOf(query: PageQuery): number {
  return (query.page - 1) * query.limit;
}
