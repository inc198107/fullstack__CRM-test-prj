import type { Category } from "../../domain/category/Category";

export interface CategoryRepository {
  findByUserId(userId: string): Promise<Category[]>;
}
