# CRM API

Node 24, Express 5 and MongoDB (Mongoose) API in TypeScript, compiled to CommonJS in `dist/`.
`README.md` describes the structure and the HTTP contract; `docs/architecture.md` holds the architecture rules.

## Commands

- `npm ci` installs dependencies.
- `npm run typecheck` checks types without writing files.
- `npm test` builds, then runs `tests/*.test.cjs` with the Node test runner. It uses fake environment
  values and Mongoose mocks, so it needs neither `.env` nor a database.
- `npm run build` compiles `src/` to `dist/`.

Run `npm run typecheck` and `npm test` before calling a change done.

## Architecture

Hexagonal, with dependencies pointing inward:

- `src/domain/` has no framework imports.
- `src/application/` holds use cases and the ports they need.
- `src/adapters/http/` holds Express routes, controllers and middleware. It does not import
  `src/infrastructure/database/`; controllers reach data only through use cases.
- `src/infrastructure/` implements the ports (Mongoose, bcrypt, JWT, config).
- `src/main/app.ts` is the only composition root.

A new feature starts with domain types and a use case with its ports, then gets its Mongoose and HTTP
adapters, and is wired only in `src/main/app.ts`.

## Rules

- Keep the existing routes, verbs and response statuses listed in `README.md`.
- Credentials come from `MONGO_URI` and `JWT_SECRET` in the environment; never put them in tracked files.
- Tests go in `tests/` as `*.test.cjs`.
- Specs go in `specs/`, implementation plans in `docs/plans/`.
