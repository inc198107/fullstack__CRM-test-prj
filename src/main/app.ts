import passport from "passport";

import { createAuthController } from "../adapters/http/controllers/auth";
import { createCategoryController } from "../adapters/http/controllers/category";
import { createHttpApplication } from "../adapters/http/app";
import { Login } from "../application/use-cases/auth/Login";
import { Register } from "../application/use-cases/auth/Register";
import { ListCategories } from "../application/use-cases/category/ListCategories";
import { configurePassport } from "../infrastructure/auth/passportJwt";
import { runtime } from "../infrastructure/config";
import { MongooseCategoryRepository } from "../infrastructure/database/mongoose/repositories/MongooseCategoryRepository";
import { MongooseUserRepository } from "../infrastructure/database/mongoose/repositories/MongooseUserRepository";
import { BcryptPasswordHasher } from "../infrastructure/security/BcryptPasswordHasher";
import { JwtTokenIssuer } from "../infrastructure/security/JwtTokenIssuer";

export function createApplication() {
  const users = new MongooseUserRepository();
  const passwords = new BcryptPasswordHasher();
  const tokens = new JwtTokenIssuer(runtime.jwt);
  const authController = createAuthController({
    login: new Login(users, passwords, tokens),
    register: new Register(users, passwords),
  });
  const categoryController = createCategoryController({
    listCategories: new ListCategories(new MongooseCategoryRepository()),
  });

  configurePassport(passport, users, runtime.jwt);
  return createHttpApplication({ passport, authController, categoryController });
}

export const app = createApplication();
