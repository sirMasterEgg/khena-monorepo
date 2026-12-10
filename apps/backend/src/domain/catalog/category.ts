import type { CategoryStatus } from "@khena/shared";

export interface Category {
  id: string;
  roomTypeId: string;
  name: string;
  slug: string;
  status: CategoryStatus;
  sortOrder: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
}

export interface CategoryWithCount extends Category {
  roomType: { id: string; name: string };
  productCount: number;
}

export interface CategoryStats {
  totalCategories: number;
  publishedCategories: number;
  draftCategories: number;
  /** Jumlah room type yang punya minimal satu kategori. */
  roomGroups: number;
}
