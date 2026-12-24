# Spec: Category list
Spec ID: SPEC-01
Status: approved
Supersedes: none

## Problem and user
An authenticated CRM user cannot see their categories. `GET /api/category/` is registered and
JWT-protected (`src/adapters/http/routes/category.ts:8`), but its handler is empty
(`src/adapters/http/controllers/category.ts:3`), so a request with a valid token never gets a response.

## Goals / Non-goals
- Goal: an authenticated user gets the list of their own categories from `GET /api/category/`.
- Goal: a user without categories gets a valid empty list, not an error.
- Goal: a persistence failure ends in the API's existing error response, without internal details.
- Goal: the existing HTTP contract in `README.md` ("Preserved HTTP contract") stays unchanged.
- Non-goal: creating, updating or deleting categories.
- Non-goal: positions.
- Non-goal: pagination.
- Non-goal: a guaranteed item order. The requirements define none, so clients and tests must not rely
  on one.
- Non-goal: `GET /api/category/:id`. Its handler stays as it is today.

## Acceptance criteria (EARS)
- AC-1 (Event-driven): WHEN an authenticated user who has categories requests `GET /api/category/`, the
  API shall answer 200 with a JSON array that holds one item for every category of that user.
- AC-2 (Ubiquitous): The `GET /api/category/` response shall contain only categories whose stored `user`
  is the authenticated user.
- AC-3 (Ubiquitous): Each item of the `GET /api/category/` array shall have exactly the fields `id`,
  `name` and `imageSrc`, all strings, where `id` is the string form of the stored `_id`.
- AC-4 (Unwanted behaviour): IF a stored category has no `imageSrc` field, THEN its item in the
  `GET /api/category/` response shall have `imageSrc` equal to `""`.
- AC-5 (Event-driven): WHEN an authenticated user who has no categories requests `GET /api/category/`,
  the API shall answer 200 with the body `[]`.
- AC-6 (Unwanted behaviour): IF a request to `GET /api/category/` fails JWT authentication, THEN the API
  shall answer 401.
- AC-7 (Unwanted behaviour): IF a persistence read needed to answer `GET /api/category/` fails, THEN the
  API shall answer 500 with the body `{ "error": "Internal server error" }`.
- AC-8 (Ubiquitous): The API shall keep every route and verb that is registered in
  `src/adapters/http/routes/` before this change.
- AC-9 (Ubiquitous): The API shall require a JWT on `GET /api/category/` and on no other route.

## Edge cases
- The user has no categories: AC-5.
- Another user has categories and the requesting user has none: `[]` (AC-2, AC-5).
- A stored category has no `user`: it is never returned to anyone (AC-2). The field is optional in the
  schema (`src/infrastructure/database/mongoose/models/CategoryModel.ts:12-15`).
- A stored category has no `imageSrc`: AC-4.
- The token is missing, malformed, expired or signed with another secret, or its `userId` is not a
  24-character hex string: AC-6.
- The token is valid but its user no longer exists: AC-6
  (`src/infrastructure/auth/passportJwt.ts:36-37`).
- Looking up the authenticated user fails, before categories are read: AC-7
  (`src/infrastructure/auth/passportJwt.ts:38`).
- The user has a large number of categories: all of them are returned in one response (AC-1), because
  pagination is out of scope.
- Categories change between two requests: each response reflects the data stored when it was read. There
  is no cache to invalidate.
- Existing data: no migration. The feature only reads the current `categories` collection.

## Non-functional requirements
- Security: the 500 response holds no text from the underlying error, and the error adapter logs only
  `server error: internal` (`src/adapters/http/middleware/error.ts:22-23`). Checked with AC-7.
- Testability: `npm run typecheck` and `npm test` pass without a `.env` file or a database
  (`README.md:39`).

## Inputs and provenance
| Data | Kind (reused / deterministic / new paid call per <unit>) | Source | Freshness | When missing |
|---|---|---|---|---|
| Authenticated user id | reused | the user that the JWT check resolves (`src/infrastructure/auth/passportJwt.ts:36-37`) | per request | 401 (AC-6) |
| `id` | deterministic | string form of `_id` in the `categories` collection | read per request | always present |
| `name` | reused | `name` in the `categories` collection (`CategoryModel.ts:4-7`) | read per request | required by the schema |
| `imageSrc` | reused | `imageSrc` in the `categories` collection (`CategoryModel.ts:8-11`) | read per request | `""` (AC-4) |

### Assumptions taken from the repository
The requirements do not state these details. Each one follows what the repository already does.
- A-1: a category belongs to the user referenced by its `user` field (`CategoryModel.ts:12-15`).
- A-2: `id` is the string form of `_id`, as users are already mapped
  (`src/infrastructure/database/mongoose/repositories/MongooseUserRepository.ts:7`).
- A-3: a missing `imageSrc` is `""`, the schema default (`CategoryModel.ts:8-11`,
  `tests/crm.test.cjs:150`).
- A-4: the persistence error response is 500 with `{ "error": "Internal server error" }`
  (`src/adapters/http/middleware/error.ts:22-23`, `tests/crm.test.cjs:177-178`).
- A-5: an unauthenticated request gets 401 (`tests/crm.test.cjs:156-165`).

## Untrusted inputs
- `name` and `imageSrc` are stored text. The API returns them unchanged as JSON strings and does not
  interpret them or fetch the image URL. Escaping them for display is up to the client.
- The JWT comes from the client. The existing JWT check validates it, and the user id is taken only from
  the user that check resolves, never from the query string or the body.

## Modules and external contract (optional)
Route: `GET /api/category/`, with the header `Authorization: Bearer <JWT>`.

| Status | Body | When |
|---|---|---|
| 200 | `[{ "id": "…", "name": "…", "imageSrc": "…" }]` | the user has categories |
| 200 | `[]` | the user has no categories |
| 401 | not defined by this spec | JWT authentication fails |
| 500 | `{ "error": "Internal server error" }` | a persistence read fails |

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant D as MongoDB
  C->>A: GET /api/category/ (Bearer JWT)
  A->>D: look up the user from the token
  alt token invalid or user not found
    A-->>C: 401
  else authenticated
    A->>D: read the user's categories
    A-->>C: 200 with an array
  end
  Note over A,D: if either read fails, the client gets 500
```

### Constraints given by the user
- Follow `docs/architecture.md`: a use case with a `CategoryRepository` port, a Mongoose repository that
  implements it, and wiring only in `src/main/app.ts`.
- Persistence errors go through the existing HTTP error adapter.
- Tests go in `tests/*.test.cjs` and use the existing Mongoose mocks.
- Keep the existing routes, verbs and response statuses listed in `README.md`.

## Open questions
- None.
