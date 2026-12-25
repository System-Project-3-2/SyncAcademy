// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import {
  api,
  as,
  createUser,
  lastCodeFor,
  PASSWORD,
  sentEmails,
  skipResendWait,
  User,
} from "./setup.js";

const wrongCode = (code) => (code === "111111" ? "222222" : "111111");

test("register, verify and log in", async () => {
  const email = "new.student@stud.kuet.ac.bd";
  const account = { name: "New", email, password: PASSWORD, idNumber: "2107001" };
  assert.equal((await api.post("/api/auth/register").send(account)).status, 201);

  const code = lastCodeFor(email);
  const stored = await User.findOne({ email }).select("+otp");
  assert.ok(stored.otp && !stored.otp.includes(code), "the code is stored hashed");

  const early = await api.post("/api/auth/login").send({ email, password: PASSWORD });
  assert.equal(early.status, 403);
  assert.equal(early.body.code, "EMAIL_NOT_VERIFIED");

  assert.equal((await api.post("/api/auth/verify-otp").send({ email, otp: code })).status, 200);
  assert.equal((await api.post("/api/auth/verify-otp").send({ email, otp: code })).status, 400);

  const login = await api
    .post("/api/auth/login")
    .send({ email: email.toUpperCase(), password: PASSWORD });
  assert.equal(login.status, 200);
  assert.equal(
    (await as(null).get("/api/users/profile").set("Authorization", `Bearer ${login.body.token}`))
      .status,
    200,
  );
  assert.deepEqual(
    Object.keys(login.body.user).filter((key) => /otp|password/i.test(key)),
    [],
  );
});

test("accounts saved with capital letters can still log in and can't be duplicated", async () => {
  await createUser("student", { email: "Mixed.Case@stud.kuet.ac.bd" });
  const email = "mixed.case@stud.kuet.ac.bd";
  assert.equal((await api.post("/api/auth/login").send({ email, password: PASSWORD })).status, 200);
  const again = await api
    .post("/api/auth/register")
    .send({ name: "X", email, password: PASSWORD, idNumber: "2107002" });
  assert.equal(again.status, 400);
});

test("five wrong codes block even the right one, until a new code is sent", async () => {
  const user = await createUser("student", { isVerified: false });
  const { email } = user;
  await api.post("/api/auth/resend-otp").send({ email });
  const code = lastCodeFor(email);

  for (let i = 0; i < 5; i += 1) {
    assert.equal(
      (await api.post("/api/auth/verify-otp").send({ email, otp: wrongCode(code) })).status,
      400,
    );
  }
  assert.equal((await api.post("/api/auth/verify-otp").send({ email, otp: code })).status, 400);

  await skipResendWait(user);
  await api.post("/api/auth/resend-otp").send({ email });
  assert.equal(
    (await api.post("/api/auth/verify-otp").send({ email, otp: lastCodeFor(email) })).status,
    200,
  );
});

test("guesses sent at the same time can't pass the limit", async () => {
  const user = await createUser("student", { isVerified: false });
  await api.post("/api/auth/resend-otp").send({ email: user.email });
  const code = lastCodeFor(user.email);
  await Promise.all(
    Array.from({ length: 20 }, () =>
      api.post("/api/auth/verify-otp").send({ email: user.email, otp: wrongCode(code) }),
    ),
  );
  const { otpAttempts } = await User.findById(user._id).select("+otpAttempts");
  assert.equal(otpAttempts, 5);
});

test("expired codes and quick resends are refused", async () => {
  const user = await createUser("student", { isVerified: false });
  const { email } = user;
  await api.post("/api/auth/resend-otp").send({ email });
  await api.post("/api/auth/resend-otp").send({ email });
  assert.equal(sentEmails.filter((mail) => mail.to === email).length, 1);

  await User.updateOne({ _id: user._id }, { $set: { otpExpiry: new Date(0) } });
  assert.equal(
    (await api.post("/api/auth/verify-otp").send({ email, otp: lastCodeFor(email) })).status,
    400,
  );
});

test("sign-up and reset codes can't be swapped", async () => {
  const { email } = await createUser("student", { isVerified: false });
  await api.post("/api/auth/resend-otp").send({ email });
  const signupCode = lastCodeFor(email);
  const wrongUse = await api
    .post("/api/auth/reset-password")
    .send({ email, otp: signupCode, newPassword: "another-password" });
  assert.equal(wrongUse.status, 400);

  await api.post("/api/auth/forgot-password").send({ email });
  const resetCode = lastCodeFor(email);
  assert.equal(
    (await api.post("/api/auth/verify-otp").send({ email, otp: resetCode })).status,
    400,
  );
  assert.equal(
    (
      await api
        .post("/api/auth/reset-password")
        .send({ email, otp: resetCode, newPassword: "another-password" })
    ).status,
    200,
  );
  assert.equal(
    (await api.post("/api/auth/login").send({ email, password: "another-password" })).status,
    200,
  );
});

test("answers don't reveal whether an account exists", async () => {
  const { email } = await createUser();
  const known = await api.post("/api/auth/forgot-password").send({ email });
  const unknown = await api
    .post("/api/auth/forgot-password")
    .send({ email: "nobody@stud.kuet.ac.bd" });
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);

  const badPassword = await api.post("/api/auth/login").send({ email, password: "wrong" });
  const noAccount = await api
    .post("/api/auth/login")
    .send({ email: "nobody@stud.kuet.ac.bd", password: "wrong" });
  assert.deepEqual([badPassword.status, badPassword.body], [noAccount.status, noAccount.body]);
});

test("auth input must be plain text", async () => {
  await createUser();
  for (const email of [{ $ne: "" }, { $gt: "" }, ["a@b.c"], 5, null]) {
    const res = await api.post("/api/auth/login").send({ email, password: PASSWORD });
    assert.equal(res.status, 400);
  }
  for (const email of [
    '"x@evil.example>"@stud.kuet.ac.bd',
    "x(evil.example)@stud.kuet.ac.bd",
    "a@b@stud.kuet.ac.bd",
  ]) {
    const res = await api
      .post("/api/auth/register")
      .send({ name: "X", email, password: PASSWORD, idNumber: "2107003" });
    assert.equal(res.status, 400, email);
  }
  const short = await api
    .post("/api/auth/register")
    .send({ name: "X", email: "short@stud.kuet.ac.bd", password: "123", idNumber: "2107003" });
  assert.equal(short.status, 400);
});

test("test accounts need an explicit opt-in, and never work in production", async (t) => {
  const register = (idNumber) =>
    api
      .post("/api/auth/register")
      .send({ name: "Dev", email: "admin@test.com", password: PASSWORD, idNumber });
  t.after(() => {
    process.env.NODE_ENV = "test";
    delete process.env.ALLOW_TEST_EMAILS;
  });

  assert.equal((await register("2107004")).status, 400);
  process.env.ALLOW_TEST_EMAILS = "true";
  process.env.NODE_ENV = "production";
  assert.equal((await register("2107004")).status, 400);
  process.env.NODE_ENV = "test";
  assert.equal((await register("2107004")).status, 201);
});

test("a new email only takes effect once confirmed", async () => {
  const user = await createUser();
  const oldEmail = user.email;
  const newEmail = "changed@stud.kuet.ac.bd";

  const change = await as(user).put("/api/users/profile", { name: "Renamed", email: newEmail });
  assert.equal(change.status, 200);
  assert.equal(change.body.user.email, oldEmail);
  assert.equal(change.body.user.pendingEmail, newEmail);
  assert.equal(
    (await api.post("/api/auth/login").send({ email: oldEmail, password: PASSWORD })).status,
    200,
  );

  const code = lastCodeFor(newEmail);
  assert.equal(
    (await as(user).post("/api/users/profile/verify-email", { otp: wrongCode(code) })).status,
    400,
  );
  const done = await as(user).post("/api/users/profile/verify-email", { otp: code });
  assert.equal(done.body.user.email, newEmail);
  assert.equal(
    (await api.post("/api/auth/login").send({ email: newEmail, password: PASSWORD })).status,
    200,
  );
});

test("a code for one new address can't confirm a different one", async () => {
  const user = await createUser();
  await as(user).put("/api/users/profile", { email: "mine@stud.kuet.ac.bd" });
  const second = await as(user).put("/api/users/profile", { email: "victim@stud.kuet.ac.bd" });
  assert.equal(second.status, 429);
  const res = await as(user).post("/api/users/profile/verify-email", {
    otp: lastCodeFor("mine@stud.kuet.ac.bd"),
  });
  assert.equal(res.body.user.email, "mine@stud.kuet.ac.bd");
});

test("an email change can't switch role or take a used address", async () => {
  const user = await createUser();
  const other = await createUser();
  for (const email of ["me@kuet.ac.bd", "me@admin.kuet.ac.bd", "me@gmail.com", other.email]) {
    assert.equal((await as(user).put("/api/users/profile", { email })).status, 400, email);
  }
});

test("tokens are only accepted in the header", async () => {
  const user = await createUser();
  const login = await api.post("/api/auth/login").send({ email: user.email, password: PASSWORD });
  const { token } = login.body;
  assert.equal((await api.get("/api/users/profile").query({ token })).status, 401);
  assert.equal(
    (await api.get("/api/users/profile").set("Authorization", "Bearer nonsense")).status,
    401,
  );

  const { exp, iat } = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
  assert.equal(exp - iat, 3600);
});
