import type { Request, RequestHandler, Response } from "express";

import type { ListCategories } from "../../../application/use-cases/category/ListCategories";
import type { Category } from "../../../domain/category/Category";
import type { User } from "../../../domain/user/User";

type CategoryResponse = { id: string; name: string; imageSrc: string };

export interface CategoryControllerDependencies {
  listCategories: ListCategories;
}

export interface CategoryController {
  getAll: RequestHandler<unknown, CategoryResponse[]>;
}

function categoryResponse({ id, name, imageSrc }: Category): CategoryResponse {
  return { id, name, imageSrc };
}

export function createCategoryController({ listCategories }: CategoryControllerDependencies): CategoryController {
  return {
    getAll: async (req: Request<unknown, CategoryResponse[]>, res: Response<CategoryResponse[]>): Promise<void> => {
      // The owner comes only from the principal resolved by the JWT check.
      const categories = await listCategories.execute((req.user as User).id);
      res.status(200).json(categories.map(categoryResponse));
    },
  };
}

export const getById: RequestHandler = (_req, _res): void => {};
export const remove: RequestHandler = (_req, _res): void => {};
export const create: RequestHandler = (_req, _res): void => {};
export const update: RequestHandler = (_req, _res): void => {};
