// SPDX-License-Identifier: MIT
/** Uploading, tagging and searching course materials. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
  as,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  fakeModel,
  Material,
  MaterialChunk,
  Quiz,
  TopicTaxonomy,
  waitUntil,
} from "./setup.js";

const fixture = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
let admin, teacher, coTeacher, otherTeacher, student, course;

before(async () => {
  [admin, teacher, coTeacher, otherTeacher, student] = await Promise.all(
    ["admin", "teacher", "teacher", "teacher", "student"].map((role) => createUser(role)),
  );
  course = await createCourse(teacher, { coTeachers: [coTeacher._id] });
  await enroll(student, course);
});

const upload = (user, file, fields = {}) => {
  const req = as(user).post("/api/materials/upload");
  for (const [name, value] of Object.entries({
    courseNo: course.courseNo,
    type: "lecture",
    ...fields,
  }))
    req.field(name, value);
  return file ? req.attach("file", fixture(file)) : req;
};

test("PDF, Word and PowerPoint files become searchable", async () => {
  const questions = {
    "heaps.pdf": "A heap keeps its smallest key at the root",
    "queues.docx": "A queue serves the oldest element first",
    "stacks.pptx": "A stack serves the newest element first",
  };
  for (const [file, query] of Object.entries(questions)) {
    const res = await upload(teacher, file, { title: file });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const found = (await as(student).post("/api/search", { query })).body;
    assert.equal(found[0].title, file);
    assert.match(found[0].matches[0], new RegExp(query));
  }
  await waitUntil(async () =>
    (await as(student).get("/api/notifications")).body.data.some(
      (n) => n.type === "material_upload",
    ),
  );
});

test("missing and unsupported files are refused", async () => {
  assert.equal((await upload(teacher, null)).status, 400);
  const text = as(teacher).post("/api/materials/upload").field("courseNo", course.courseNo);
  assert.equal((await text.attach("file", Buffer.from("x"), "notes.txt")).status, 400);
});

test("a material is edited and deleted by its owner or an admin", async () => {
  const { _id } = await createMaterial(course, teacher, "Notes");
  const url = `/api/materials/${_id}`;
  assert.equal((await as(coTeacher).put(url, { title: "x" })).status, 403);
  assert.equal((await as(student).put(url, { title: "x" })).status, 403);
  const edited = (
    await as(admin).put(url, { title: "New", type: "slides", topicTags: "Heaps, Stacks" })
  ).body;
  assert.deepEqual([edited.title, edited.type], ["New", "slides"]);
  assert.deepEqual(
    edited.topicTags.map((t) => t.topicId),
    ["heaps", "stacks"],
  );

  assert.equal((await as(coTeacher).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal(await MaterialChunk.countDocuments({ materialId: _id }), 0);
  assert.equal((await as(teacher).delete(url)).status, 404);
  assert.equal((await as(teacher).put(url, {})).status, 404);
  assert.equal((await as(teacher).get(url)).status, 404);
});

test("the material list is paged and filtered", async () => {
  const lab = await createCourse(teacher);
  for (const type of ["slides", "slides", "notes"])
    await createMaterial(lab, teacher, "x", { type });
  const page = (await as(teacher).get(`/api/materials?courseNo=${lab.courseNo}&page=1&limit=2`))
    .body;
  assert.deepEqual([page.data.length, page.pagination.total], [2, 3]);
  assert.equal(page.data[0].textContent, undefined);
  assert.equal(
    (await as(teacher).get(`/api/materials?courseNo=${lab.courseNo}&type=notes`)).body.length,
    1,
  );
});

test("weak or meaningless searches return nothing useful instead of noise", async () => {
  const search = (query) => as(student).post("/api/search", { query });
  for (const query of ["", "ab", "stack", "?!?! a$$ b%% ^^", "aaaa aaaa"]) {
    assert.equal((await search(query)).status, 400, query);
  }
  assert.equal((await as(student).post("/api/search", { query: 5 })).status, 400);
  assert.deepEqual((await search("medieval castle architecture in northern France")).body, []);
});

test("search history belongs to the user and can be cleared", async () => {
  const query = "a queue serves the oldest element first";
  await as(student).post("/api/search", { query, courseNo: course.courseNo });
  const history = (user) => as(user).get("/api/search/history?limit=1");
  assert.equal((await history(student)).body[0].query, query);
  assert.deepEqual((await history(coTeacher)).body, []);

  const suggest = async (q) => (await as(student).get(`/api/search/suggestions?q=${q}`)).body;
  assert.ok((await suggest("oldest")).some((s) => s.type === "history"));
  assert.ok((await suggest(course.courseNo)).some((s) => s.type === "course"));
  assert.deepEqual(await suggest("q"), []);
  assert.equal((await as(student).delete("/api/search/history")).status, 200);
  assert.deepEqual((await history(student)).body, []);
});

test("search says why it is unavailable", async (t) => {
  const key = process.env.HUGGINGFACE_API_KEY;
  t.after(() => {
    process.env.HUGGINGFACE_API_KEY = key;
  });
  delete process.env.HUGGINGFACE_API_KEY;
  assert.equal(
    (await as(student).post("/api/search", { query: "binary search tree" })).status,
    503,
  );
  const before = await Material.countDocuments();
  assert.equal((await upload(teacher, "heaps.pdf")).status, 503);
  assert.equal(
    await Material.countDocuments(),
    before,
    "no material is saved that search can't find",
  );
});

test("topics are defined per course and found in text through their other names", async () => {
  const topic = {
    courseId: course._id,
    unitId: "u1",
    unitName: "Trees",
    topicName: "Priority Queue",
  };
  const add = (user, body) => as(user).post("/api/topic-tags/taxonomy", body);
  assert.equal((await add(student, topic)).status, 403);
  assert.equal((await add(otherTeacher, topic)).status, 403);
  assert.equal((await add(teacher, { ...topic, topicName: "" })).status, 400);
  const { topicId } = (await add(teacher, topic)).body;
  await add(teacher, { ...topic, unitName: "Renamed" });
  assert.equal(
    await TopicTaxonomy.countDocuments({ course: course._id }),
    1,
    "saving again updates it",
  );

  const alias = (user, body) =>
    as(user).post("/api/topic-tags/aliases", { alias: "Binary Heap!", topicId, ...body });
  assert.equal((await alias(otherTeacher, { courseId: course._id })).status, 403);
  assert.equal((await alias(teacher)).status, 403, "an alias for every course needs an admin");
  assert.equal((await alias(teacher, { alias: "", courseId: course._id })).status, 400);
  assert.equal((await alias(teacher, { courseId: course._id })).status, 201);

  const material = await createMaterial(course, teacher, "The binary heap is stored in an array");
  const tag = (user) => as(user).post(`/api/topic-tags/materials/${material._id}/auto-tag`);
  assert.equal((await tag(otherTeacher)).status, 403);
  assert.deepEqual(
    (await tag(teacher)).body.topicTags.map((t) => t.topicId),
    [topicId],
  );

  const setTags = (user, topicTags) =>
    as(user).put(`/api/topic-tags/materials/${material._id}/topic-tags`, { topicTags });
  assert.equal((await setTags(otherTeacher, [])).status, 403);
  assert.deepEqual(
    (await setTags(teacher, [{ topicId: "arrays" }])).body.topicTags.map((t) => t.source),
    ["manual"],
  );
});

test("quiz questions are tagged, and the report shows what is missing", async () => {
  const lab = await createCourse(teacher);
  await as(teacher).post("/api/topic-tags/taxonomy", {
    courseId: lab._id,
    unitId: "u",
    unitName: "U",
    topicName: "Hashing",
  });
  const options = ["a", "b", "c", "d"];
  const quiz = await Quiz.create({
    course: lab._id,
    createdBy: teacher._id,
    title: "Q",
    totalQuestions: 2,
    questions: [
      { questionText: "Why is hashing fast?", options, correctAnswer: 0 },
      { questionText: "Why?", options, correctAnswer: 0 },
    ],
  });
  const url = `/api/topic-tags/quizzes/${quiz._id}`;
  assert.equal((await as(otherTeacher).post(`${url}/auto-tag`)).status, 403);
  assert.equal((await as(teacher).post(`${url}/auto-tag`)).body.updatedQuestions, 1);

  const report = `/api/topic-tags/reports/${lab._id}`;
  assert.equal((await as(otherTeacher).get(report)).status, 403);
  const before = (await as(teacher).get(report)).body;

  const second = `${url}/questions/${quiz.questions[1]._id}/topic-tags`;
  assert.equal((await as(otherTeacher).put(second, { topicTags: [] })).status, 403);
  assert.equal(
    (await as(teacher).put(second, { topicTags: [{ topicId: "hashing" }] })).body.topicTags.length,
    1,
  );
  assert.equal(
    (await as(teacher).put(`${url}/questions/${lab._id}/topic-tags`, { topicTags: [] })).status,
    404,
  );
  assert.notDeepEqual((await as(teacher).get(report)).body, before);
});

test("the tutor's status page says whether the model can answer", async (t) => {
  t.after(() => {
    fakeModel.isOnline = true;
  });
  assert.equal((await as(student).get("/api/chat/health")).body.healthy, true);
  fakeModel.isOnline = false;
  assert.equal((await as(student).get("/api/chat/health")).body.healthy, false);
  assert.equal((await as(null).get("/api/chat/health")).status, 401);
});

test("old chats are listed, opened and deleted by their owner", async () => {
  const { sessionId } = (
    await as(student).post("/api/chat", { message: "Which element does a queue serve first?" })
  ).body;
  const list = async (user) => (await as(user).get("/api/chat/sessions")).body;
  assert.equal((await list(student))[0].messageCount, 2);
  assert.deepEqual(await list(teacher), []);
  assert.equal((await as(teacher).delete(`/api/chat/sessions/${sessionId}`)).status, 404);
  assert.equal((await as(student).delete(`/api/chat/sessions/${sessionId}`)).status, 200);
  await as(student).post("/api/chat", { message: "Hello" });
  assert.equal((await as(student).delete("/api/chat/sessions")).status, 200);
  assert.deepEqual(await list(student), []);
});

test("topics are suggested when a teacher uploads a file without choosing any", async () => {
  const lab = await createCourse(teacher);
  await as(teacher).post("/api/topic-tags/taxonomy", {
    courseId: lab._id,
    unitId: "u",
    unitName: "U",
    topicName: "Heaps",
  });
  const tagsOf = async (fields) =>
    (await upload(teacher, "heaps.pdf", { courseNo: lab.courseNo, ...fields })).body.topicTags.map(
      (tag) => [tag.topicId, tag.source],
    );
  assert.deepEqual(await tagsOf({}), [["heaps", "auto"]]);
  assert.deepEqual(await tagsOf({ topicTags: "Memory" }), [["memory", "manual"]]);
  assert.deepEqual(
    (await upload(teacher, "heaps.pdf")).body.topicTags.filter((t) => t.topicId === "heaps"),
    [],
    "a course only gets its own topics",
  );
});
