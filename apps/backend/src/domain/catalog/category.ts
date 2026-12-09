import type { CategoryStatus } from "@khena/shared";

export interface Category {
  id: string;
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
  productCount: number;
}
