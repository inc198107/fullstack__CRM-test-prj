const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { resolve } = require("node:path");
const test = require("node:test");
const passport = require("passport");

const root = process.env.APP_ROOT;
if (!root) throw new Error("APP_ROOT must be set by scripts/test.cjs");

function load(relativeModule) {
  const moduleValue = require(resolve(root, relativeModule));
  return moduleValue.default ?? moduleValue;
}

async function request(app, path, options = {}) {
  const server = createServer(app);
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  try {
    const { port } = server.address();
    return await fetch(`http://127.0.0.1:${port}${path}`, options);
  } finally {
    await new Promise((resolveClose, rejectClose) => server.close((error) => error ? rejectClose(error) : resolveClose()));
  }
}

function responder(handler) {
  return (_req, res) => {
    res.status(200).json({ handler });
  };
}

// A null handler marks the JWT-protected route: it must answer 401 without a token.
const routes = [
  ["GET", "/api/category/", null],
  ["GET", "/api/category/abc", "category.getById"],
  ["DELETE", "/api/category/abc", "category.remove"],
  ["POST", "/api/category/", "category.create"],
  ["PATCH", "/api/category/abc", "category.update"],
  ["POST", "/api/auth/login", "auth.login"],
  ["POST", "/api/auth/register", "auth.register"],
  ["GET", "/api/auth/logout", "auth.logout"],
  ["GET", "/api/analytics/overview", "analytics.overview"],
  ["GET", "/api/analytics/analytics", "analytics.analytics"],
  ["GET", "/api/orders/", "orders.getAll"],
  ["POST", "/api/orders/", "orders.create"],
  ["GET", "/api/position/abc", "position.getByCategoryId"],
  ["POST", "/api/position/", "position.create"],
  ["PATCH", "/api/position/abc", "position.update"],
  ["DELETE", "/api/position/abc", "position.remove"],
];

test("AC-8, AC-9: every route and verb is kept and only GET /api/category/ requires a JWT", async (t) => {
  // The stub handlers never answer. Routers read them on creation, so replace them first.
  // category.getAll is left alone: the request without a token never reaches it.
  const stubs = {
    analytics: ["overview", "analytics"],
    category: ["getById", "remove", "create", "update"],
    orders: ["getAll", "create"],
    position: ["getByCategoryId", "create", "update", "remove"],
  };
  for (const [moduleName, exportNames] of Object.entries(stubs)) {
    const controllerModule = load(`adapters/http/controllers/${moduleName}`);
    for (const exportName of exportNames) {
      t.mock.method(controllerModule, exportName, responder(`${moduleName}.${exportName}`));
    }
  }

  const { configurePassport } = load("infrastructure/auth/passportJwt");
  const { createHttpApplication } = load("adapters/http/app");
  const authenticator = new passport.Passport();
  configurePassport(authenticator, { findById: async () => null }, process.env.JWT_SECRET);
  const app = createHttpApplication({
    passport: authenticator,
    authController: {
      login: responder("auth.login"),
      register: responder("auth.register"),
      logout: responder("auth.logout"),
    },
    categoryController: { getAll: responder("category.getAll") },
  });

  for (const [method, path, handler] of routes) {
    await t.test(`${method} ${path}`, async () => {
      const response = await request(app, path, { method, signal: AbortSignal.timeout(5_000) });
      if (handler === null) {
        assert.equal(response.status, 401);
        return;
      }
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { handler });
    });
  }
});
