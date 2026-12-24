import type { CategoryRepository } from "../../../../application/ports/CategoryRepository";
import type { Category } from "../../../../domain/category/Category";
import { CategoryModel } from "../models/CategoryModel";

function toDomainCategory(document: InstanceType<typeof CategoryModel>): Category {
  return {
    id: document._id.toString(),
    name: document.name,
    imageSrc: document.imageSrc ?? "",
  };
}

export class MongooseCategoryRepository implements CategoryRepository {
  async findByUserId(userId: string): Promise<Category[]> {
    const documents = await CategoryModel.find({ user: userId }).select("name imageSrc");
    return documents.map(toDomainCategory);
  }
}
