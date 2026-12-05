# Architecture rules

## Modules
- API module: `src/adapters/http/` (routes, controllers, middleware).
- DB module: `src/infrastructure/database/` (Mongoose models, repositories).
- Application: `src/application/` (use cases and ports).

## Rules
- The API module (`src/adapters/http/`) does not import the DB module
  (`src/infrastructure/database/`) directly. Controllers reach data only
  through use cases in `src/application/use-cases`, which depend on ports
  in `src/application/ports`; `src/main/` wires the Mongoose repositories in.
