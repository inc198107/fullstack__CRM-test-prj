# Plan: Category list
Status: approved (by the user, 2026-12-24, via /sdd-engineering:run-plan)

## Overview
Source: `specs/SPEC-01-category-list.md` (SPEC-01, status: approved).
Execution mode: **single-agent**. The user delegated the choice to the planner with the rule "multi-agent
if the tasks can genuinely be split into slices with disjoint owned paths, otherwise single-agent".
The reason is in D-1.
Executed by one `implementer` run after the user approves this plan.

`GET /api/category/` is already routed and JWT-protected, but its handler never answers. The plan adds
the missing vertical slice (domain type, port, use case, Mongoose repository, controller, wiring) and
fixes the current HTTP contract with a test before any code changes.

The caller reported that the user approves in advance if every AC is covered. The coverage table below is
there for that check. The planner left the status as draft; the status line was set to approved after
the coverage table was checked against the spec's AC list.

## Acceptance criteria (from the spec, ids unchanged)
- AC-1 — 200 with a JSON array holding one item for every category of the authenticated user → T2, T3, T4, T5, T6
- AC-2 — only categories whose stored `user` is the authenticated user → T2, T3, T4, T5
- AC-3 — each item has exactly `id`, `name`, `imageSrc`, all strings, `id` is the string form of `_id` → T2, T3, T4, T5, T6
- AC-4 — a stored category without `imageSrc` is returned with `imageSrc` equal to `""` → T3, T5, T6
- AC-5 — a user without categories gets 200 with `[]` → T2, T3, T4, T5, T6
- AC-6 — a request that fails JWT authentication gets 401 → T4, T5, T6
- AC-7 — a failed persistence read gives 500 with `{ "error": "Internal server error" }` → T3, T4, T5, T6
- AC-8 — every route and verb registered in `src/adapters/http/routes/` before this change is kept → T1, T4
- AC-9 — a JWT is required on `GET /api/category/` and on no other route → T1, T4

### AC -> task coverage
| AC | Implemented by | Proven by (test) |
|---|---|---|
| AC-1 | T2, T3, T4 | T5: cases 1, 2, 4 |
| AC-2 | T2, T3, T4 | T5: cases 1, 2, 5, 6 |
| AC-3 | T2, T3, T4 | T5: cases 2, 3, 4 |
| AC-4 | T3 | T5: cases 3, 4 |
| AC-5 | T2, T3, T4 | T5: cases 1, 6 |
| AC-6 | existing `src/infrastructure/auth/passportJwt.ts`, kept in the route by T4 | T5: case 7; `tests/crm.test.cjs:156` |
| AC-7 | T3 and T4 (errors are not caught, so they reach the existing `errorHandler`) | T5: cases 1, 8, 9 |
| AC-8 | T4 (route table unchanged) | T1 |
| AC-9 | T4 (`passport.authenticate` stays on this one route) | T1 |

All 9 criteria are covered. None is left without a task or a test.

## Plan-readiness
| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | OK | the route exists (`src/adapters/http/routes/category.ts:8`), the data exists (`CategoryModel.ts`) |
| AC-2 | OK | `user` is an ObjectId ref in `CategoryModel.ts:12-15`; the principal is resolved in `passportJwt.ts:36-37` |
| AC-3 | OK | same `_id.toString()` mapping as `MongooseUserRepository.ts:7` |
| AC-4 | OK | schema default `""` (`CategoryModel.ts:8-11`) |
| AC-5 | OK | `find` returns an empty array |
| AC-6 | OK | already works: `passportJwt.ts:29-37`, `tests/crm.test.cjs:156-165` |
| AC-7 | OK | `passportJwt.ts:38` passes lookup errors on; Express 5 forwards rejected handlers to `errorHandler` (`error.ts:16-24`) |
| AC-8 | OK | 16 routes in 5 router files, listed in T1 |
| AC-9 | OK | matches `README.md` ("remains the only JWT-protected route") |

Spec status is `approved`, there is no open `[NEEDS CLARIFICATION]`, all AC ids are stable, and no AC
conflicts with another AC, with `README.md` or with `docs/architecture.md`.

## Decisions
The user delegated all "how" choices to the planner's recommended option. Each entry is such a default.

- D-1 — Execution mode -> **single-agent**. The work is one dependent chain of small edits: port, then
  repository and controller, then wiring, then tests. Only the repository (T3) and the HTTP part of T4
  could be written at the same time on separate files, and even they cannot be verified separately:
  `npm test` deletes and rebuilds the shared `dist/` (`package.json` scripts `clean`, `build`, `test`), so
  two parallel runs would break each other, and `tsc` checks all of `src/`, so one agent's unfinished
  signature change fails the other agent's check. Parallel agents would add handoff cost and save nothing.
- D-2 — Where the use case lives and its name -> `ListCategories` in
  `src/application/use-cases/category/`. It mirrors `use-cases/auth/Login.ts`.
- D-3 — Port shape -> one method, `findByUserId(userId: string): Promise<Category[]>`. The owner is a
  required argument, so no caller can ask for an unscoped list (AC-2). No create, update or delete methods,
  because they are non-goals.
- D-4 — Domain type -> `Category { id, name, imageSrc }` without the owner id. Nothing in this feature
  reads the owner after the query.
- D-5 — Controller shape -> `createCategoryController({ listCategories })` returns `{ getAll }`, following
  `createAuthController`. The stubs `getById`, `remove`, `create` and `update` stay as they are, as module
  exports. Alternative: move all five into the factory. Rejected, because the spec says the
  `GET /api/category/:id` handler stays as it is today and the other three are non-goals.
- D-6 — Response mapping -> the controller maps each item to `id`, `name`, `imageSrc` explicitly instead of
  sending the domain object. A field added to `Category` later then cannot leak into the response (AC-3).
- D-7 — Source of the user id -> `(req.user as User).id`, where `User` is the domain type the JWT check
  returns. Never the query string or the body. If `req.user` were ever missing, this throws and ends in
  500 before any query runs. Alternative: augment the global `Express.User` type. Rejected as a
  project-wide type change for one use.
- D-8 — Reading from Mongoose -> `CategoryModel.find({ user: userId }).select("name imageSrc")` with normal
  documents, like `MongooseUserRepository.findById`. Alternative: `.lean()`, which is faster on large lists
  but skips schema defaults and differs from the existing repository. Rejected for now.
- D-9 — Missing image -> the repository maps `document.imageSrc ?? ""`. Mongoose already applies the default
  when the field is absent (AC-4), but not when `null` is stored, and AC-3 requires a string.
- D-10 — Errors -> no `try/catch` in the use case, repository or controller. Express 5 passes a rejected
  handler to the existing `errorHandler`, as `/api/auth/register` already relies on (`tests/crm.test.cjs:167`).
- D-11 — Route contract test goes first (T1) -> it must pass on the code as it is today and again,
  unedited, after T4. This is what proves "registered before this change" in AC-8.
- D-12 — Test files -> two new files, with their own copies of the small `load` and `request` helpers.
  Node runs each test file in its own process, so the shared `passport` singleton that
  `tests/crm.test.cjs` reconfigures cannot affect them. Alternative: extract shared helpers. Rejected,
  because it would rewrite the existing test file for about 20 lines.

## Recommendations
- Adopted: contract test before the change (D-11), explicit response mapping (D-6), `?? ""` in the
  repository (D-9), minimal controller factory (D-5).
- Not adopted: `.lean()` (D-8), moving the stub handlers (D-5), extracting test helpers (D-12), an index on
  `categories.user` (see Risks).

## Architecture changes
New files:
- `src/domain/category/Category.ts`
- `src/application/ports/CategoryRepository.ts`
- `src/application/use-cases/category/ListCategories.ts`
- `src/infrastructure/database/mongoose/repositories/MongooseCategoryRepository.ts`
- `tests/http-contract.test.cjs`
- `tests/category.test.cjs`

Changed files:
- `src/adapters/http/controllers/category.ts`: `getAll` export replaced by `createCategoryController`
- `src/adapters/http/routes/category.ts`: `createCategoryRouter(passport, controller)`
- `src/adapters/http/app.ts`: new dependency `categoryController`
- `src/main/app.ts`: wiring
- `tests/crm.test.cjs`: one call in the existing 401 test (line 162)
- `README.md`: sections named in T6

Contracts (names and signatures are fixed; bodies are up to the implementer):
```ts
// src/domain/category/Category.ts
export interface Category {
  readonly id: string;
  readonly name: string;
  readonly imageSrc: string;
}

// src/application/ports/CategoryRepository.ts
export interface CategoryRepository {
  findByUserId(userId: string): Promise<Category[]>;
}

// src/application/use-cases/category/ListCategories.ts
export class ListCategories {
  constructor(categories: CategoryRepository);
  execute(userId: string): Promise<Category[]>;
}

// src/infrastructure/database/mongoose/repositories/MongooseCategoryRepository.ts
export class MongooseCategoryRepository implements CategoryRepository {}

// src/adapters/http/controllers/category.ts
type CategoryResponse = { id: string; name: string; imageSrc: string };
export interface CategoryControllerDependencies { listCategories: ListCategories }
export interface CategoryController { getAll: RequestHandler<unknown, CategoryResponse[]> }
export function createCategoryController(deps: CategoryControllerDependencies): CategoryController;
// getById, remove, create, update: unchanged exports

// src/adapters/http/routes/category.ts
export function createCategoryRouter(passport: PassportStatic, controller: CategoryController): Router;

// src/adapters/http/app.ts
export interface HttpApplicationDependencies {
  passport: PassportStatic;
  authController: AuthController;
  categoryController: CategoryController;
}
```
No migration, no schema change, no new dependency, no new or removed route.

## Tasks

### Phase 1 — Fix the current contract

#### T1 — Route contract test
- Action: add `tests/http-contract.test.cjs`. It builds the app with `createHttpApplication` and checks every
  route over HTTP without a token.
  1. Replace the empty stub handlers before the app is created, because they never answer. Use
     `t.mock.method(<controller module>, "<export>", responder)` on the modules loaded from
     `adapters/http/controllers/{analytics,category,orders,position}`. Each responder answers 200 with
     `{ handler: "<module>.<export>" }`.
  2. Pass a fake `authController` (`login`, `register`, `logout`) and a fake `categoryController`
     (`getAll`), both made of the same kind of responders. Today's code ignores `categoryController`; T4
     starts using it.
  3. Use a fresh `new passport.Passport()` set up by `configurePassport` with a repository whose
     `findById` returns `null`.
  4. Check this table; for all routes except the first, the answer is 200 and names the expected handler:

     | Verb and path | Expected without a token |
     |---|---|
     | GET `/api/category/` | 401 |
     | GET `/api/category/:id` | `category.getById` |
     | DELETE `/api/category/:id` | `category.remove` |
     | POST `/api/category/` | `category.create` |
     | PATCH `/api/category/:id` | `category.update` |
     | POST `/api/auth/login` | `auth.login` |
     | POST `/api/auth/register` | `auth.register` |
     | GET `/api/auth/logout` | `auth.logout` |
     | GET `/api/analytics/overview` | `analytics.overview` |
     | GET `/api/analytics/analytics` | `analytics.analytics` |
     | GET `/api/orders/` | `orders.getAll` |
     | POST `/api/orders/` | `orders.create` |
     | GET `/api/position/:categoryId` | `position.getByCategoryId` |
     | POST `/api/position/` | `position.create` |
     | PATCH `/api/position/:id` | `position.update` |
     | DELETE `/api/position/:id` | `position.remove` |
- Satisfies: AC-8, AC-9 · Decisions: D-11, D-12
- Module: `tests/`
- Type: test
- Skills to use: none (the repository uses `node:test` in CommonJS, not Vitest)
- Owned paths: `tests/http-contract.test.cjs`
- Depends-on: none
- Known gotchas:
  - Routers read the stub exports when they are created, so mock first and call `createHttpApplication` after.
  - Do not mock `category.getAll`: that export disappears in T4, and the 401 case never reaches the handler.
  - Load compiled modules through `APP_ROOT`, as `load` does in `tests/crm.test.cjs:10-16`.
  - Test names state the AC ids, for example `AC-8, AC-9: ...`.
- Acceptance:
  - `npm test` exits 0 with no file under `src/` changed yet. Proves the table is today's contract (AC-8, AC-9 baseline).
  - All 16 rows are checked by the test.

### Phase 2 — Core

#### T2 — Domain type, port and use case
- Action: add `Category`, `CategoryRepository` and `ListCategories` with the signatures from "Architecture
  changes". `execute` passes the user id to `findByUserId` and returns the result. An empty list is a
  normal result, not a special case. Errors are not caught.
- Satisfies: AC-1, AC-2, AC-3, AC-5 (enables them: owner-scoped port, item shape) · Decisions: D-2, D-3, D-4, D-10
- Module: `src/domain/`, `src/application/`
- Type: core
- Skills to use: `ts-quality:typescript-expert`
- Owned paths: `src/domain/category/Category.ts`, `src/application/ports/CategoryRepository.ts`,
  `src/application/use-cases/category/ListCategories.ts`
- Depends-on: T1
- Known gotchas:
  - `erasableSyntaxOnly` is on in `tsconfig.json`: no constructor parameter properties and no enums.
    Declare the field and assign it in the constructor, as in `Login.ts:11-19`.
  - No imports from Express, Mongoose, `adapters/` or `infrastructure/` in these folders (`CLAUDE.md`).
  - Use `import type` for types and relative paths without an extension, as in the existing files.
- Acceptance:
  - `npm run typecheck` exits 0.
  - `git grep --untracked -nE "infrastructure/|adapters/|mongoose|express" -- src/domain src/application` prints nothing.
  - Behaviour is proven by T5 case 1 (AC-1, AC-2, AC-5).

### Phase 3 — Adapters and wiring

#### T3 — Mongoose category repository
- Action: add `MongooseCategoryRepository`. `findByUserId` runs
  `CategoryModel.find({ user: userId }).select("name imageSrc")` and maps each document with a
  `toDomainCategory` function: `id` from `_id.toString()`, `name`, and `imageSrc ?? ""`. No limit, no sort,
  no `try/catch`.
- Satisfies: AC-1, AC-2, AC-3, AC-4, AC-5, AC-7 · Decisions: D-8, D-9, D-10
- Module: `src/infrastructure/database/`
- Type: backend
- Skills to use: `ts-quality:typescript-expert`, `ts-quality:security`
- Owned paths: `src/infrastructure/database/mongoose/repositories/MongooseCategoryRepository.ts`
- Depends-on: T2
- Known gotchas:
  - Follow `MongooseUserRepository.ts`: a module-level mapping function typed with
    `InstanceType<typeof CategoryModel>`.
  - Keep the call chain exactly `find(filter).select(fields)`; the mocks in T5 imitate it.
  - Never pass an undefined `user` in the filter: it could match categories of other users or without an
    owner (AC-2). The port's `string` type and D-7 prevent it, so do not make the argument optional.
  - Do not change `CategoryModel.ts`; its name and defaults are checked in `tests/crm.test.cjs:140-154`.
- Acceptance:
  - `npm run typecheck` exits 0.
  - Behaviour is proven by T5 cases 2 and 3 (AC-1, AC-2, AC-3, AC-4), case 6 (AC-5) and case 8 (AC-7).

#### T4 — Controller, route, HTTP app and composition root
- Action: these edits only compile together, so they are one task.
  1. `controllers/category.ts`: replace the `getAll` stub with `createCategoryController`. `getAll` reads the
     id from `req.user` (D-7), awaits `listCategories.execute(id)` and answers
     `res.status(200).json(...)` with explicitly mapped items (D-6). Leave the other four exports untouched.
  2. `routes/category.ts`: add the `controller` parameter and use `controller.getAll` after the existing
     `passport.authenticate("jwt", { session: false })`. No other line of the route table changes.
  3. `adapters/http/app.ts`: accept `categoryController` and pass it to `createCategoryRouter`.
  4. `main/app.ts`: create `MongooseCategoryRepository`, `ListCategories` and the controller, and pass the
     controller to `createHttpApplication`.
  5. `tests/crm.test.cjs:162`: pass a stub controller as the second argument, for example
     `{ getAll: (_req, res) => res.status(200).json([]) }`. Nothing else in this file changes.
- Satisfies: AC-1, AC-2, AC-3, AC-5, AC-6, AC-7, AC-8, AC-9 · Decisions: D-5, D-6, D-7, D-10
- Module: `src/adapters/http/`, `src/main/`
- Type: backend
- Skills to use: `ts-quality:typescript-expert`, `ts-quality:security`
- Owned paths: `src/adapters/http/controllers/category.ts`, `src/adapters/http/routes/category.ts`,
  `src/adapters/http/app.ts`, `src/main/app.ts`, `tests/crm.test.cjs`
- Depends-on: T2, T3
- Known gotchas:
  - The existing test at `tests/crm.test.cjs:162` calls `createCategoryRouter(passport)`. Without step 5 the
    router throws on `controller.getAll` and that test fails.
  - `src/adapters/http/` must not import `src/infrastructure/database/` (`docs/architecture.md`). Only
    `src/main/app.ts` creates the repository.
  - `req.user` is typed as an empty `Express.User`, so it needs the cast to the domain `User` type.
  - If `tsc` cannot infer the route types for the typed `getAll`, declare it as plain `RequestHandler` and
    type the response items in the mapping function. Do not use `any`.
  - Do not edit `middleware/error.ts` or `passportJwt.ts`. Both already do what AC-6 and AC-7 need.
- Acceptance:
  - `npm run typecheck` exits 0.
  - `npm test` exits 0, with `tests/http-contract.test.cjs` not edited since T1 (AC-8, AC-9), and the
    existing 401 test in `tests/crm.test.cjs` green (AC-6).
  - `git grep --untracked -nE "infrastructure/|mongoose" -- src/adapters src/application src/domain` prints nothing.
  - `git diff src/adapters/http/controllers/category.ts` shows no change to `getById`, `remove`, `create`, `update`.
  - AC-1, AC-2, AC-3, AC-5 and AC-7 through this code are proven by T5 cases 4 to 9.

### Phase 4 — Proof and documentation

#### T5 — Category list tests
- Action: add `tests/category.test.cjs`. Each test name starts with the AC ids it proves.

  Core and repository:
  1. Use case (AC-1, AC-2, AC-5, AC-7): `ListCategories` with a fake port passes the user id on, returns
     the list, returns `[]`, and lets a rejected read through.
  2. Repository (AC-1, AC-2, AC-3): the filter holds the given user id; every matching document is
     mapped; `id` is a string equal to `_id`.
  3. Repository (AC-3, AC-4): a document without `imageSrc` and one with `imageSrc: null` both give `""`.

  Composed app from `main/app`, with a real signed token and Mongoose mocks:

  4. (AC-1, AC-3, AC-4) A user with several categories, one of them stored without `imageSrc`, gets 200 and
     exactly the expected items. A second run with 250 categories returns 250 items.
  5. (AC-2) Categories of another user and a category without `user` are not returned, also when the
     request adds `?user=<other user id>`.
  6. (AC-2, AC-5) A user without categories gets 200 and `[]` while another user has some.
  7. (AC-6) 401, and `CategoryModel.find` is not called, for: no token, a malformed token, an expired token,
     a token signed with another secret, a `userId` that is not 24-character hex, and a user that no
     longer exists.
  8. (AC-7) The category read fails: 500 with exactly `{ error: "Internal server error" }`.
  9. (AC-7) The user lookup fails: the same 500, and `CategoryModel.find` is not called.

  For cases 8 and 9, also mock `console.error` and check that it was called only with
  `server error: internal`, and that the body does not contain the text of the underlying error.
- Satisfies: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7 · Decisions: D-12
- Module: `tests/`
- Type: test
- Skills to use: none (`node:test` in CommonJS; follow `tests/crm.test.cjs`)
- Owned paths: `tests/category.test.cjs`
- Depends-on: T4
- Known gotchas:
  - Mock with `t.mock.method(Model, "find" | "findById", ...)`. Both real calls are chained, so the mock
    returns an object with `select: async () => ...`.
  - Make the fake `find` apply its filter to an in-memory list that holds several owners and one category
    without an owner. A mock that returns a fixed list would pass even with the wrong filter.
  - Build returned documents with `CategoryModel.hydrate({...})` to get real Mongoose defaults. For case 3
    use plain objects, because hydrating fills in a missing `imageSrc` before the mapping is reached.
  - The order of items is not guaranteed by the spec: sort by `id` before comparing.
  - Do not call `configurePassport` in this file. It would replace the strategy that `main/app` set on the
    shared `passport` object.
  - Sign tokens with `process.env.JWT_SECRET`, which `scripts/test.cjs` sets. Never write a real secret.
- Acceptance:
  - `npm test` exits 0 and its output lists tests naming each of AC-1 to AC-7.
  - It passes without a `.env` file and without a running MongoDB.

#### T6 — README
- Action: update the parts of `README.md` that this change makes untrue, and describe the new response.
  - "Structure": add `CategoryRepository` to the ports and `MongooseCategoryRepository` to the
    implementations; say that only the category list is implemented, and that the other Category endpoints,
    Position, Orders and Analytics are not.
  - Add a short "Category list" section: `GET /api/category/`, the 200 body with its three fields, `""` for a
    missing image, `[]` for no categories, 401, 500, and that the item order is not guaranteed.
  - "Limitations": the remaining non-auth use cases are still to be implemented.
- Satisfies: AC-1, AC-3, AC-4, AC-5, AC-6, AC-7 (documents their behaviour; the proof is T5)
- Module: repository root docs
- Type: docs
- Skills to use: none
- Owned paths: `README.md`
- Depends-on: T4, T5
- Known gotchas:
  - The "Preserved HTTP contract" section must stay word for word as it is (goal in the spec).
  - Do not touch anything in `specs/`.
- Acceptance:
  - `git diff README.md` shows no changed line inside "Preserved HTTP contract".
  - The statuses and fields in the new section match the table "Modules and external contract" in the spec.

## Single-agent slice
- Order: T1 -> T2 -> T3 -> T4 -> T5 -> T6; one implementer run.
- Owned paths (union): `src/domain/category/Category.ts`, `src/application/ports/CategoryRepository.ts`,
  `src/application/use-cases/category/ListCategories.ts`,
  `src/infrastructure/database/mongoose/repositories/MongooseCategoryRepository.ts`,
  `src/adapters/http/controllers/category.ts`, `src/adapters/http/routes/category.ts`,
  `src/adapters/http/app.ts`, `src/main/app.ts`, `tests/http-contract.test.cjs`,
  `tests/category.test.cjs`, `tests/crm.test.cjs`, `README.md`
- Types / skills (union): core, backend, test, docs / `ts-quality:typescript-expert`, `ts-quality:security`
- Checkpoints:
  - after T1: `npm test` (must be green before `src/` is touched)
  - after T2 and T3: `npm run typecheck`
  - after T4: `npm run typecheck`, `npm test`
  - after T5: `npm test`
  - after T6: `npm run typecheck`, `npm test`
- Stop and report instead of working around it if T1 fails on the untouched code: the baseline would then
  differ from this plan.

## Testing
- Commands, from `CLAUDE.md` and `package.json`: `npm run typecheck` (types only) and `npm test` (builds to
  `dist/`, then runs every `tests/*.test.cjs` with the Node test runner and fake environment values).
- There is no script for a single test file and no lint or test job in CI; the only workflow is the DevDigest
  review. The layer rules are therefore checked with the `git grep` commands in T2 and T4.
- `npm test` deletes and rebuilds `dist/`. Do not run it twice at the same time in one working copy.

## Risks
- **Large lists.** `categories.user` has no index and the list has no limit, so each request scans the
  collection. Pagination is a non-goal, and an index is a schema change the spec does not ask for.
  Consider an index when the collection grows.
- **Categories stored without a `name`.** The schema requires `name`, and the spec relies on that. A document
  written around the schema would come back without `name`, against AC-3. The plan adds no fallback.
- **Errors carrying a 4xx status.** `errorHandler` passes errors with a `status` or `statusCode` of 400-499 on
  to Express instead of answering 500. A search of the installed `mongoose` and `mongodb` sources found no
  error that sets either field, so AC-7 holds without a change there.
- **Repeat requests with `If-None-Match`.** Express answers 304 when the list has not changed. This is default
  Express behaviour for GET responses and is left alone.
- **Found outside the scope, not planned:** the other category routes have no JWT check, which AC-9 requires
  for now, so adding real handlers there later needs a contract decision first. `POST /api/auth/register`
  returns the password hash in its response (`src/adapters/http/controllers/auth.ts:29`).
- **Working copy.** `specs/` and `.claude/` are not committed, and the current branch is
  `chore/sdd-engineering-plugin`. Decide on a feature branch before the implementer starts.

## Success criteria
- An authenticated user gets their own categories, and nobody else's, from `GET /api/category/`.
- `npm run typecheck` and `npm test` pass without a `.env` file or a database.
- The route contract test from T1 passes before and after the change without edits.
- Every AC from AC-1 to AC-9 is named by at least one passing test.

## Red-flags check
- [x] Every AC maps to >=1 task, and every task has `Satisfies:` with >=1 AC id that exists in the spec
- [x] Every AC is proven by an Acceptance command or a test task that names it
- [x] No task creates, edits, approves or re-statuses a spec, and no requirement was added or clarified here
- [x] The spec passed the plan-readiness check (no open NEEDS CLARIFICATION)
- [x] The execution mode follows the user's delegated rule (D-1), and the plan's shape matches it
- [x] Dependencies form a DAG (T1 -> T2 -> T3 -> T4 -> T5 -> T6)
- [x] multi-agent: no overlapping owned paths inside a wave (not applicable, single-agent)
- [x] Every Acceptance is measurable, and every command in it exists in the repository
- [x] No task touches a do-not-touch path
- [x] Nothing was executed: no code edits, no implementer or reviewer runs, no test runs
