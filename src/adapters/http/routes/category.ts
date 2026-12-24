import { Router } from "express";
import type { PassportStatic } from "passport";

import { create, getById, remove, update } from "../controllers/category";
import type { CategoryController } from "../controllers/category";

export function createCategoryRouter(passport: PassportStatic, controller: CategoryController): Router {
  const router = Router();
  router.get("/", passport.authenticate("jwt", { session: false }), controller.getAll);
  router.get("/:id", getById);
  router.delete("/:id", remove);
  router.post("/", create);
  router.patch("/:id", update);
  return router;
}
