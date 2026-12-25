// SPDX-License-Identifier: MIT
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { api, as, createCourse, createUser, PASSWORD, User } from "./setup.js";

let admin, student;

before(async () => {
  admin = await createUser("admin");
  student = await createUser();
});

test("responses carry security headers", async () => {
  const res = await api.get("/");
  assert.equal(res.headers["x-content-type-options"], "nosniff");
  assert.equal(res.headers["x-powered-by"], undefined);
});

test("only listed websites may call the API", async (t) => {
  t.after(() => {
    delete process.env.CORS_ORIGINS;
  });
  const allowed = async (origin) =>
    (await api.get("/").set("Origin", origin)).headers["access-control-allow-origin"];

  assert.equal(await allowed("http://localhost:3000"), "http://localhost:3000");
  assert.equal(await allowed("https://evil.example"), undefined);
  process.env.CORS_ORIGINS = "https://a.example/, https://b.example";
  assert.equal(await allowed("https://a.example"), "https://a.example");
  assert.equal(await allowed("http://localhost:3000"), undefined);
});

test("database operators and oversized or broken requests are refused", async () => {
  assert.equal((await as(admin).get("/api/admin/users?role[$ne]=student")).status, 400);
  assert.equal((await as(student).put("/api/users/profile", { name: { $gt: "" } })).status, 400);
  assert.equal(
    (await as(student).post("/api/search", { query: "x".repeat(1_100_000) })).status,
    413,
  );
  const broken = await api
    .post("/api/auth/login")
    .set("Content-Type", "application/json")
    .send("{oops");
  assert.equal(broken.status, 400);
});

test("search text is taken literally", async () => {
  await createCourse(await createUser("teacher"), { courseNo: "C++ (Lab)" });
  const find = async (text) =>
    await as(admin).get(`/api/courses?search=${encodeURIComponent(text)}`);
  assert.equal((await find("C++ (")).body.data.length, 1);
  assert.equal((await find(".*")).body.data.length, 0);
  assert.equal((await find("(a+)+$")).status, 200);
  assert.equal((await as(admin).get("/api/admin/users?search=%5B")).status, 200);
});

test("page sizes are capped", async () => {
  for (const query of ["limit=100000", "limit=-5", "limit=abc&page=-1", "page=abc"]) {
    const res = await as(admin).get(`/api/courses?${query}`);
    assert.equal(res.status, 200, query);
    assert.ok(res.body.pagination.limit >= 1 && res.body.pagination.limit <= 200, query);
    assert.equal(res.body.pagination.page, 1);
  }
});

test("server errors are generic, and bad IDs are a client error", async (t) => {
  assert.equal((await as(student).get("/api/materials/not-an-id")).status, 400);

  t.mock.method(console, "error", () => {});
  t.mock.method(User, "findOne", () => {
    throw new Error("connection to db-host:27017 lost");
  });
  const res = await api.post("/api/auth/login").send({ email: "a@b.co", password: PASSWORD });
  assert.equal(res.status, 500);
  assert.doesNotMatch(JSON.stringify(res.body), /db-host/);
  assert.match(console.error.mock.calls[0].arguments[0], /db-host/);
});

test("code fields never reach a client", async () => {
  await User.updateOne({ _id: student._id }, { $set: { otp: "hash", otpExpiry: new Date() } });
  for (const res of [
    await as(admin).get("/api/admin/users"),
    await as(admin).get(`/api/admin/users/${student._id}`),
    await as(student).get("/api/users/profile"),
  ]) {
    assert.equal(res.status, 200);
    assert.doesNotMatch(JSON.stringify(res.body), /otp|password/i);
  }
});

test("repeated requests are limited", async (t) => {
  t.after(() => {
    delete process.env.TEST_RATE_LIMITS;
  });
  process.env.TEST_RATE_LIMITS = "true";
  const repeat = async (times, call) => {
    let last;
    for (let i = 0; i < times; i += 1) last = (await call()).status;
    return last;
  };

  const login = (email) => () => api.post("/api/auth/login").send({ email, password: "wrong" });
  assert.equal(await repeat(10, login(student.email)), 400);
  assert.equal(await repeat(1, login(student.email)), 429);
  assert.equal(await repeat(1, login(admin.email)), 400, "other accounts are not affected");

  const forgot = () => api.post("/api/auth/forgot-password").send({ email: student.email });
  assert.equal(await repeat(6, forgot), 429);
  assert.equal(await repeat(16, () => as(student).post("/api/chat", { message: "" })), 429);
  assert.equal(await repeat(41, () => as(student).post("/api/search", { query: "" })), 429);

  const teacher = await createUser("teacher");
  assert.equal(await repeat(11, () => as(teacher).post("/api/quizzes/generate", {})), 429);
});
