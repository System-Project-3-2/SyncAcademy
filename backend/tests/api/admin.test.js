// SPDX-License-Identifier: MIT
/** User management, dashboards and the synthetic data generator. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import {
  api,
  as,
  Course,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  Enrollment,
  LearningEvent,
  Material,
  MaterialChunk,
  PASSWORD,
  Quiz,
  QuizAttempt,
  SyntheticDataset,
  SyntheticLearner,
  TopicMastery,
  TopicTaxonomy,
  User,
} from "./setup.js";

let admin, teacher, student;

before(async () => {
  [admin, teacher, student] = await Promise.all(
    ["admin", "teacher", "student"].map((role) => createUser(role)),
  );
});

test("admin pages are for admins", async () => {
  for (const [user, status] of [
    [null, 401],
    [student, 403],
    [teacher, 403],
    [admin, 200],
  ]) {
    assert.equal((await as(user).get("/api/admin/users")).status, status);
    assert.equal((await as(user).get("/api/admin/users/stats")).status, status);
  }
  assert.equal((await as(teacher).post("/api/admin/synthetic-data/generate", {})).status, 403);
  assert.equal((await as(teacher).post("/api/admin/synthetic-data/cleanup", {})).status, 403);
  assert.equal((await as(teacher).delete(`/api/admin/users/${student._id}`)).status, 403);
});

test("an admin creates, changes and deletes accounts", async () => {
  const fields = {
    name: "New",
    email: "made@stud.kuet.ac.bd",
    password: "made-by-admin",
    role: "student",
    idNumber: "2107001",
  };
  const create = (extra) => as(admin).post("/api/admin/users", { ...fields, ...extra });
  for (const extra of [{ name: "" }, { role: "owner" }, { idNumber: "12" }]) {
    assert.equal((await create(extra)).status, 400, JSON.stringify(extra));
  }
  const { status, body } = await create();
  assert.equal(status, 201);
  assert.equal(body.user.password, undefined);
  assert.equal((await create({ idNumber: "2107002" })).status, 400, "the email is taken");
  assert.equal(
    (await create({ email: "other@stud.kuet.ac.bd" })).status,
    400,
    "the ID number is taken",
  );

  const login = (password) => api.post("/api/auth/login").send({ email: fields.email, password });
  assert.equal((await login(fields.password)).status, 200);

  const url = `/api/admin/users/${body.user._id}`;
  const update = (values) => as(admin).put(url, values);
  assert.equal((await update({ email: student.email })).status, 400);
  assert.equal((await update({ role: "owner" })).status, 400);
  assert.equal((await update({ idNumber: "x" })).status, 400);
  const changed = (await update({ name: "Renamed", password: "another-one", idNumber: "" })).body
    .user;
  assert.deepEqual([changed.name, changed.idNumber, changed.role], ["Renamed", "", "student"]);
  assert.equal((await login(fields.password)).status, 400);
  assert.equal((await login("another-one")).status, 200);

  assert.equal((await as(admin).get(url)).body.name, "Renamed");
  assert.equal((await as(admin).delete(url)).status, 200);
  assert.equal((await as(admin).get(url)).status, 404);
  assert.equal((await as(admin).delete(url)).status, 404);
  assert.equal((await update({ name: "x" })).status, 404);
  assert.equal(
    (await as(admin).delete(`/api/admin/users/${admin._id}`)).status,
    400,
    "not your own account",
  );
});

test("the user list is filtered, searched and paged", async () => {
  await createUser("student", { name: "Zubair", isVerified: false });
  const names = async (query) =>
    (await as(admin).get(`/api/admin/users?${query}`)).body.map((u) => u.name);
  assert.deepEqual(await names("search=zubair"), ["Zubair"]);
  assert.deepEqual(await names("isVerified=false"), ["Zubair"]);
  assert.ok(!(await names("role=teacher")).includes("Zubair"));
  const page = (await as(admin).get("/api/admin/users?page=1&limit=1")).body;
  assert.equal(page.data.length, 1);
  assert.equal(page.pagination.total, await User.countDocuments());
  const stats = (await as(admin).get("/api/admin/users/stats")).body;
  assert.equal(stats.unverified, 1);
  assert.equal(stats.totalUsers, stats.students + stats.teachers + stats.admins);
});

test("each role has its own dashboard, and the landing page needs no login", async () => {
  const course = await createCourse(teacher);
  await createMaterial(course, teacher, "Notes");
  await enroll(student, course);

  assert.equal((await api.get("/api/stats/public")).body.materials, 1);
  for (const [role, user] of Object.entries({ admin, teacher, student })) {
    assert.equal((await as(user).get(`/api/stats/${role}`)).status, 200, role);
    for (const other of ["admin", "teacher", "student"].filter((name) => name !== role)) {
      assert.equal((await as(user).get(`/api/stats/${other}`)).status, 403);
    }
  }
  const own = (await as(teacher).get("/api/stats/teacher")).body;
  assert.equal(own.enrollments.totalStudents, 1);
  assert.equal(own.materials.total, 1);
  assert.equal((await as(student).get("/api/stats/student")).body.enrollments.enrolledCourses, 1);
  assert.equal((await as(admin).get("/api/stats/admin")).body.enrollments.total, 1);
});

test("a user changes their own profile and password", async () => {
  const user = await createUser();
  assert.equal((await as(null).get("/api/users/profile")).status, 401);
  assert.equal((await as(user).get("/api/users/profile")).body.email, user.email);
  assert.equal((await as(user).put("/api/users/profile", { name: "Changed" })).status, 200);
  assert.equal((await User.findById(user._id)).name, "Changed");

  const change = (currentPassword, newPassword) =>
    as(user).put("/api/users/change-password", { currentPassword, newPassword });
  assert.equal((await change("wrong-password", "brand-new-one")).status, 400);
  assert.equal((await change(PASSWORD, "x")).status, 400);
  assert.equal((await change(PASSWORD, "brand-new-one")).status, 200);
  assert.equal(
    (await api.post("/api/auth/login").send({ email: user.email, password: "brand-new-one" }))
      .status,
    200,
  );

  const avatar = (name) =>
    as(user).put("/api/users/avatar").attach("avatar", Buffer.from("image"), name);
  assert.equal((await avatar("me.html")).status, 400);
  assert.equal((await avatar("me.png")).status, 200);
  assert.match((await User.findById(user._id)).avatar, /^https:/);
});

const SMALL = {
  teachers: 1,
  students: 5,
  coursesPerTeacher: 1,
  materialsPerCourse: 3,
  quizzesPerCourse: 1,
  eventsPerEnrollment: 5,
  enrollmentsPerStudent: 1,
};

test("synthetic data is created and removed without touching real data", async () => {
  const real = async () => [
    await User.countDocuments(),
    await Course.countDocuments(),
    await Material.countDocuments(),
  ];
  const before = await real();
  const chunksBefore = await MaterialChunk.countDocuments();
  const generate = (body) =>
    as(admin).post("/api/admin/synthetic-data/generate", { ...SMALL, ...body });

  const { status, body } = await generate({ namespace: "Demo A", realFileMode: true });
  assert.equal(status, 201, JSON.stringify(body));
  assert.equal(body.namespace, "demo-a");
  assert.deepEqual(body.summary, {
    teachers: 1,
    students: 5,
    courses: 1,
    materials: 3,
    materialChunks: (await MaterialChunk.countDocuments()) - chunksBefore,
    quizzes: 1,
    enrollments: 5,
    learningEvents: 25,
    topicMasteryRecords: await TopicMastery.countDocuments(),
  });
  assert.equal(body.searchProblem, null);
  assert.ok(body.summary.materialChunks >= 3);
  assert.equal(await SyntheticLearner.countDocuments(), 5);
  assert.deepEqual(await LearningEvent.distinct("metadata.synthetic"), [true]);

  const { email, password } = {
    email: body.sampleAccounts.student,
    password: body.sampleAccounts.password,
  };
  assert.equal((await api.post("/api/auth/login").send({ email, password })).status, 200);
  assert.equal((await generate({ namespace: "demo-a" })).status, 400, "the name is taken");

  const cleanup = (values) => as(admin).post("/api/admin/synthetic-data/cleanup", values);
  assert.equal((await cleanup({ confirm: true })).status, 400);
  assert.equal((await cleanup({ namespace: "demo-a" })).status, 400);
  const cleaned = await cleanup({ namespace: "demo-a", confirm: true });
  assert.equal(cleaned.status, 200);
  assert.equal(cleaned.body.summary.users, 6);
  assert.deepEqual(await real(), before);
  for (const model of [
    LearningEvent,
    TopicMastery,
    Quiz,
    TopicTaxonomy,
    SyntheticLearner,
    SyntheticDataset,
  ])
    assert.equal(await model.countDocuments(), 0);
  assert.equal(await Enrollment.countDocuments(), 1);
});

test("synthetic data can be generated twice", async () => {
  for (const namespace of ["synth-1001", "synth-1002"]) {
    const res = await as(admin).post("/api/admin/synthetic-data/generate", { ...SMALL, namespace });
    assert.equal(res.status, 201, namespace);
  }
});

const signIn = async (email, password) => {
  const { token } = (await api.post("/api/auth/login").send({ email, password })).body;
  const send = (method) => (url, body) =>
    api[method](url).set("Authorization", `Bearer ${token}`).send(body);
  return { get: send("get"), post: send("post") };
};

test("a wrong answer on a generated quiz leads to material on its topic", async () => {
  const { body } = await as(admin).post("/api/admin/synthetic-data/generate", {
    ...SMALL,
    materialsPerCourse: 6,
    namespace: "loop",
    seed: 5,
  });
  assert.deepEqual([body.synthetic, body.seed, body.checksum.length], [true, "5", 64]);
  const student = await signIn(body.sampleAccounts.student, body.sampleAccounts.password);
  const { _id: studentId } = await User.findOne({ email: body.sampleAccounts.student });
  await Promise.all([
    LearningEvent.deleteMany({ student: studentId }),
    TopicMastery.deleteMany({ student: studentId }),
  ]);

  const quiz = await Quiz.findOne({ title: /^Synthetic Quiz 1 - LOOP/ });
  const topicOf = (question) => question.topicTags[0].topicId;
  const missed = topicOf(quiz.questions[3]);
  const answers = quiz.questions.map((question, questionIndex) => ({
    questionIndex,
    selectedAnswer: (question.correctAnswer + (topicOf(question) === missed ? 1 : 0)) % 4,
  }));
  assert.equal((await student.post(`/api/quizzes/${quiz._id}/attempt`, { answers })).status, 201);

  const insights = (await student.get(`/api/kt/insights/${quiz.course}`)).body;
  assert.deepEqual(
    insights.weakTopics.items.map((topic) => topic.topicId),
    [missed],
  );
  const [first] = insights.recommendations.items;
  assert.equal(first.topicId, missed);
  const material = await Material.findById(first.materialId);
  assert.equal(material.topicTags[0].topicId, missed);
  assert.match(material.title, /^Synthetic/);

  // Search finds the generated text
  const query = quiz.questions[3].explanation;
  const found = (await student.post("/api/search", { query })).body;
  assert.match(found[0].matches.join(" "), new RegExp(query.slice(0, 30).replace(/\W/g, ".")));

  await as(admin).post("/api/admin/synthetic-data/cleanup", { namespace: "loop", confirm: true });
  assert.equal(await QuizAttempt.countDocuments({ student: studentId }), 0);
});

test("a failed generation leaves nothing behind", async (t) => {
  const count = async () => [await User.countDocuments(), await Course.countDocuments()];
  const before = await count();
  t.mock.method(LearningEvent, "insertMany", async () => {
    throw new Error("The database stopped");
  });
  const res = await as(admin).post("/api/admin/synthetic-data/generate", {
    ...SMALL,
    namespace: "broken",
    realFileMode: true,
  });
  assert.equal(res.status, 500);
  assert.deepEqual(await count(), before);
  assert.equal(await SyntheticDataset.countDocuments({ namespace: "broken" }), 0);
});
