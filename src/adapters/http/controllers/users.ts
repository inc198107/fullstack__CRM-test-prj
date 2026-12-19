import type { RequestHandler } from "express";

import { UserModel } from "../../../infrastructure/database/mongoose/models/UserModel";

/** Finds users whose email contains the `q` query parameter. */
export const searchUsers: RequestHandler = async (req, res, next): Promise<void> => {
  try {
    const users = await UserModel.find({ $where: `this.email.includes('${req.query.q}')` });
    res.status(200).json(users);
  } catch (error) {
    next(error);
  }
};
