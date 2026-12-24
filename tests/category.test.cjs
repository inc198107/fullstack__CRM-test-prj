const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { resolve } = require("node:path");
const test = require("node:test");
const jwt = require("jsonwebtoken");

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

const userId = "507f1f77bcf86cd799439011";
const otherUserId = "507f1f77bcf86cd799439022";

function objectId(number) {
  return number.toString(16).padStart(24, "0");
}

function byId(items) {
  return [...items].sort((left, right) => left.id.localeCompare(right.id));
}

const ownRecords = [
  { _id: objectId(1), name: "drinks", imageSrc: "uploads/drinks.png", user: userId },
  { _id: objectId(2), name: "desserts", user: userId },
  { _id: objectId(3), name: "soups", imageSrc: "uploads/soups.png", user: userId },
];
const ownItems = [
  { id: objectId(1), name: "drinks", imageSrc: "uploads/drinks.png" },
  { id: objectId(2), name: "desserts", imageSrc: "" },
  { id: objectId(3), name: "soups", imageSrc: "uploads/soups.png" },
];
const foreignRecords = [
  { _id: objectId(101), name: "foreign", imageSrc: "uploads/foreign.png", user: otherUserId },
  { _id: objectId(102), name: "ownerless", imageSrc: "uploads/ownerless.png" },
];

// Applies the filter to the records, so that a wrong filter returns the wrong categories.
function mockCategories(t, records) {
  const { CategoryModel } = load("infrastructure/database/mongoose/models/CategoryModel");
  return t.mock.method(CategoryModel, "find", (filter = {}) => ({
    select: async () => records
      .filter((record) => Object.entries(filter).every(([key, value]) => String(record[key]) === String(value)))
      .map((record) => CategoryModel.hydrate({ ...record })),
  }));
}

function mockUsers(t, select) {
  const { UserModel } = load("infrastructure/database/mongoose/models/UserModel");
  return t.mock.method(UserModel, "findById", (id) => ({ select: async () => select(id) }));
}

function existingUser(id) {
  return { _id: id, email: "user@example.test", password: "hash" };
}

function bearer(payload = { userId }, secret = process.env.JWT_SECRET) {
  return `Bearer ${jwt.sign(payload, secret)}`;
}

function getCategories(path = "/api/category/", authorization = bearer()) {
  const headers = authorization === null ? {} : { authorization };
  return request(load("main/app").app, path, { headers, signal: AbortSignal.timeout(5_000) });
}

test("AC-1, AC-2, AC-5, AC-7: ListCategories returns what the port reads for the given user", async () => {
  const { ListCategories } = load("application/use-cases/category/ListCategories");
  const calls = [];
  const items = [{ id: objectId(1), name: "drinks", imageSrc: "" }];
  const listCategories = new ListCategories({
    findByUserId: async (id) => {
      calls.push(id);
      return id === userId ? items : [];
    },
  });

  assert.deepEqual(await listCategories.execute(userId), items);
  assert.deepEqual(await listCategories.execute(otherUserId), []);
  assert.deepEqual(calls, [userId, otherUserId]);

  const failure = new Error("read failure");
  const failing = new ListCategories({ findByUserId: async () => { throw failure; } });
  await assert.rejects(failing.execute(userId), (error) => error === failure);
});

test("AC-1, AC-2, AC-3: the repository filters by owner and maps every document", async (t) => {
  const { MongooseCategoryRepository } = load("infrastructure/database/mongoose/repositories/MongooseCategoryRepository");
  const find = mockCategories(t, [...ownRecords, ...foreignRecords]);

  const categories = await new MongooseCategoryRepository().findByUserId(userId);

  assert.deepEqual(find.mock.calls.map((call) => call.arguments), [[{ user: userId }]]);
  assert.deepEqual(byId(categories), ownItems);
});

test("AC-3, AC-4: the repository gives an empty imageSrc for a missing or null value", async (t) => {
  const { MongooseCategoryRepository } = load("infrastructure/database/mongoose/repositories/MongooseCategoryRepository");
  const { CategoryModel } = load("infrastructure/database/mongoose/models/CategoryModel");
  // Plain objects: hydrating would fill in the missing field before the mapping is reached.
  t.mock.method(CategoryModel, "find", () => ({
    select: async () => [
      { _id: objectId(1), name: "missing" },
      { _id: objectId(2), name: "null", imageSrc: null },
    ],
  }));

  assert.deepEqual(await new MongooseCategoryRepository().findByUserId(userId), [
    { id: objectId(1), name: "missing", imageSrc: "" },
    { id: objectId(2), name: "null", imageSrc: "" },
  ]);
});

test("AC-1, AC-3, AC-4: a user gets every own category with exactly id, name and imageSrc", async (t) => {
  mockUsers(t, existingUser);
  const records = [...ownRecords];
  mockCategories(t, records);

  const response = await getCategories();
  assert.equal(response.status, 200);
  assert.deepEqual(byId(await response.json()), ownItems);

  for (let number = 1000; records.length < 250; number += 1) {
    records.push({ _id: objectId(number), name: `category ${number}`, user: userId });
  }
  const largeResponse = await getCategories();
  assert.equal(largeResponse.status, 200);
  const items = await largeResponse.json();
  assert.equal(items.length, 250);
  assert.equal(new Set(items.map((item) => item.id)).size, 250);
});

test("AC-2: categories of another user or without a user are never returned", async (t) => {
  mockUsers(t, existingUser);
  mockCategories(t, [...ownRecords, ...foreignRecords]);

  for (const path of ["/api/category/", `/api/category/?user=${otherUserId}`]) {
    const response = await getCategories(path);
    assert.equal(response.status, 200);
    assert.deepEqual(byId(await response.json()), ownItems);
  }
});

test("AC-2, AC-5: a user without categories gets an empty list", async (t) => {
  mockUsers(t, existingUser);
  mockCategories(t, foreignRecords);

  const response = await getCategories();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test("AC-6: a request that fails JWT authentication gets 401 and reads no categories", async (t) => {
  let userExists = true;
  mockUsers(t, (id) => userExists ? existingUser(id) : null);
  const find = mockCategories(t, ownRecords);
  const expired = { userId, exp: Math.floor(Date.now() / 1000) - 60 };
  const rejected = [
    ["no token", null],
    ["malformed token", "Bearer not-a-token"],
    ["expired token", bearer(expired)],
    ["another secret", bearer({ userId }, "another-test-secret")],
    ["userId that is not an object id", bearer({ userId: "not-an-object-id" })],
  ];

  for (const [name, authorization] of rejected) {
    const response = await getCategories("/api/category/", authorization);
    assert.equal(response.status, 401, name);
  }

  userExists = false;
  const response = await getCategories();
  assert.equal(response.status, 401, "user no longer exists");
  assert.equal(find.mock.callCount(), 0);
});

async function assertInternalError(response, errorMock, detail) {
  assert.equal(response.status, 500);
  const body = await response.text();
  assert.doesNotMatch(body, new RegExp(detail));
  assert.deepEqual(JSON.parse(body), { error: "Internal server error" });
  assert.deepEqual(errorMock.mock.calls.map((call) => call.arguments), [["server error: internal"]]);
}

test("AC-7: a failed category read gives the internal error response", async (t) => {
  const { CategoryModel } = load("infrastructure/database/mongoose/models/CategoryModel");
  mockUsers(t, existingUser);
  t.mock.method(CategoryModel, "find", () => ({
    select: async () => { throw new Error("sensitive category detail"); },
  }));
  const errorMock = t.mock.method(console, "error", () => {});

  await assertInternalError(await getCategories(), errorMock, "sensitive category detail");
});

test("AC-7: a failed user lookup gives the internal error response and reads no categories", async (t) => {
  mockUsers(t, () => { throw new Error("sensitive user detail"); });
  const find = mockCategories(t, ownRecords);
  const errorMock = t.mock.method(console, "error", () => {});

  await assertInternalError(await getCategories(), errorMock, "sensitive user detail");
  assert.equal(find.mock.callCount(), 0);
});
