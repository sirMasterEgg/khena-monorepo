import type { AuditInfo } from "../shared/audit";

export interface RoomType extends AuditInfo {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface RoomTypeWithCount extends RoomType {
  /** Jumlah kategori aktif. */
  categoryCount: number;
}
