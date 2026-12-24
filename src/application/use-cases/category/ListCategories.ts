import type { Category } from "../../../domain/category/Category";
import type { CategoryRepository } from "../../ports/CategoryRepository";

export class ListCategories {
  private readonly categories: CategoryRepository;

  constructor(categories: CategoryRepository) {
    this.categories = categories;
  }

  async execute(userId: string): Promise<Category[]> {
    return this.categories.findByUserId(userId);
  }
}
