import type { Request, RequestHandler, Response } from "express";

import { CategoryModel } from "../../../infrastructure/database/mongoose/models/CategoryModel";

export const getAll: RequestHandler = async (req: Request, res: Response): Promise<void> => {
  const user = req.user as { id: string } | undefined;
  const categories = await CategoryModel.find({ user: user?.id });
  res.status(200).json(categories);
};
export const getById: RequestHandler = (_req, _res): void => {};
export const remove: RequestHandler = (_req, _res): void => {};
export const create: RequestHandler = (_req, _res): void => {};
export const update: RequestHandler = (_req, _res): void => {};
