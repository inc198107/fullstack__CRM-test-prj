import { Router } from "express";

import { searchUsers } from "../controllers/users";

/** Builds the router of the user search endpoint. */
export function createUsersRouter(): Router {
  const router = Router();
  router.get("/search", searchUsers);
  return router;
}
