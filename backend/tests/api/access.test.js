// SPDX-License-Identifier: MIT
import test, { before } from "node:test";
import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
import {
  as,
  Course,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  fakeModel,
  Material,
  MaterialChunk,
  modelPrompts,
  TopicTaxonomy,
} from "./setup.js";

const NETWORK_TEXT =
  "Routing protocols choose the best path between networks using distance vector tables.";
const SECRET_TEXT = "Routing protocols secret exam answers choose the best path between networks.";
const QUESTION = "Which routing protocols choose the best path between networks?";

let admin, teacher, coTeacher, otherTeacher, student, dropped, outsider;
let course, otherCourse, material, otherMaterial;

before(async () => {
  [admin, teacher, coTeacher, otherTeacher, student, dropped, outsider] = await Promise.all(
    ["admin", "teacher", "teacher", "teacher", "student", "student", "student"].map((role) =>
      createUser(role),
    ),
  );
  course = await createCourse(teacher, { coTeachers: [coTeacher._id] });
  otherCourse = await createCourse(otherTeacher);
  material = await createMaterial(course, teacher, NETWORK_TEXT);
  otherMaterial = await createMaterial(otherCourse, otherTeacher, SECRET_TEXT);
  await enroll(student, course);
  await enroll(dropped, course, "dropped");
  await enroll(outsider, otherCourse);
});

const statuses = async (users, call) => {
  const result = {};
  for (const [name, user] of Object.entries(users)) result[name] = (await call(as(user))).status;
  return result;
};
const everyone = () => ({
  anonymous: null,
  student,
  dropped,
  outsider,
  teacher,
  coTeacher,
  otherTeacher,
  admin,
});

test("a material and its link open only for its own course", async () => {
  const expected = {
    anonymous: 401,
    student: 200,
    dropped: 403,
    outsider: 403,
    teacher: 200,
    coTeacher: 200,
    otherTeacher: 403,
    admin: 200,
  };
  for (const path of ["", "/signed-url"]) {
    assert.deepEqual(
      await statuses(everyone(), (u) => u.get(`/api/materials/${material._id}${path}`)),
      expected,
    );
  }
});

test("material lists can be narrowed but not widened", async () => {
  const ids = async (user, query = "") =>
    (await as(user).get(`/api/materials${query}`)).body.map((item) => item._id);
  const own = [String(material._id)];

  assert.deepEqual(await ids(student), own);
  assert.deepEqual(await ids(coTeacher), own);
  assert.deepEqual(await ids(dropped), []);
  assert.deepEqual(await ids(student, `?courseNo=${otherCourse.courseNo}`), []);
  assert.deepEqual(await ids(teacher, `?courseNo=${otherCourse.courseNo}`), []);
  assert.deepEqual(await ids(student, "?search=Notes"), own);
  assert.equal((await ids(admin)).length, 2);
});

test("search and suggestions stay inside the user's courses", async () => {
  const search = async (user, body = {}) =>
    (await as(user).post("/api/search", { query: QUESTION, ...body })).body.map(
      (r) => r.materialId,
    );

  assert.deepEqual(await search(student), [String(material._id)]);
  assert.deepEqual(await search(teacher), [String(material._id)]);
  assert.deepEqual(await search(dropped), []);
  assert.deepEqual(await search(student, { courseNo: otherCourse.courseNo }), []);
  assert.equal((await search(admin)).length, 2);
  assert.equal((await as(null).post("/api/search", { query: QUESTION })).status, 401);

  const suggestions = async (user) =>
    JSON.stringify((await as(user).get("/api/search/suggestions?q=Notes")).body);
  assert.match(await suggestions(student), new RegExp(course.courseNo));
  assert.doesNotMatch(await suggestions(student), new RegExp(otherCourse.courseNo));
});

test("the tutor only reads the user's own courses", async () => {
  const ask = async (user, filters) => {
    modelPrompts.length = 0;
    const res = await as(user).post("/api/chat", { message: QUESTION, filters });
    assert.equal(res.status, 200);
    return {
      prompt: modelPrompts.join("\n"),
      courses: [...new Set(res.body.message.sources.map((s) => s.courseNo))],
    };
  };

  for (const user of [student, teacher, coTeacher]) {
    const answer = await ask(user);
    assert.deepEqual(answer.courses, [course.courseNo]);
    assert.doesNotMatch(answer.prompt, /secret exam/);
  }
  for (const filters of [
    { courseNo: otherCourse.courseNo },
    { courseNo: [otherCourse.courseNo] },
  ]) {
    const answer = await ask(student, filters);
    assert.ok(!answer.courses.includes(otherCourse.courseNo));
    assert.doesNotMatch(answer.prompt, /secret exam/);
  }
  assert.deepEqual((await ask(dropped)).courses, []);
  assert.deepEqual((await ask(admin, { courseNo: otherCourse.courseNo })).courses, [
    otherCourse.courseNo,
  ]);

  const operator = await as(student).post("/api/chat", {
    message: QUESTION,
    filters: { courseNo: { $ne: "" } },
  });
  assert.equal(operator.status, 400);
  assert.equal((await as(null).post("/api/chat", { message: QUESTION })).status, 401);
});

test("an offline model gives a clear message without internal details", async (t) => {
  t.after(() => {
    fakeModel.isOnline = true;
  });
  fakeModel.isOnline = false;
  const res = await as(student).post("/api/chat", { message: QUESTION });
  assert.equal(res.status, 503);
  assert.deepEqual(Object.keys(res.body), ["message"]);

  const quiz = await as(teacher).post("/api/quizzes/generate", {
    courseId: course._id,
    title: "Q",
  });
  assert.equal(quiz.status, 503);
});

test("quizzes can't be generated from another course's material", async () => {
  fakeModel.quizReply = "{}";
  modelPrompts.length = 0;
  const own = await as(teacher).post("/api/quizzes/generate", {
    courseId: course._id,
    title: "Q",
    materialId: otherMaterial._id,
  });
  assert.equal(own.status, 400);
  assert.equal(modelPrompts.length, 0);
  const wrongTeacher = await as(otherTeacher).post("/api/quizzes/generate", {
    courseId: course._id,
    title: "Q",
  });
  assert.equal(wrongTeacher.status, 403);
});

test("materials can only be added to a course the teacher manages", async () => {
  const file = Buffer.from("not really a document");
  const upload = (user, courseNo) =>
    as(user)
      .post("/api/materials/upload")
      .field("courseNo", courseNo)
      .field("type", "lecture")
      .field("courseTitle", "X")
      .attach("file", file, "a.pdf");
  assert.equal((await upload(teacher, otherCourse.courseNo)).status, 403);
  assert.equal((await upload(teacher, "NO-SUCH-COURSE")).status, 403);
  assert.equal((await upload(student, course.courseNo)).status, 403);

  const move = await as(teacher).put(`/api/materials/${material._id}`, {
    courseNo: otherCourse.courseNo,
  });
  assert.equal(move.status, 403);
  assert.equal((await Material.findById(material._id)).courseNo, course.courseNo);
  assert.equal(
    (await as(teacher).put(`/api/materials/${material._id}`, { title: "Notes 2" })).status,
    200,
  );
});

const createPdf = (text) =>
  new Promise((resolve) => {
    const parts = [];
    const doc = new PDFDocument();
    doc.on("data", (part) => parts.push(part)).on("end", () => resolve(Buffer.concat(parts)));
    doc.text(text).end();
  });

test("a co-teacher's upload is stored under the course and becomes searchable", async () => {
  const lab = await createCourse(teacher, { coTeachers: [coTeacher._id] });
  const res = await as(coTeacher)
    .post("/api/materials/upload")
    .field("courseNo", lab.courseNo.toLowerCase())
    .field("type", "lecture")
    .field("newTopics", JSON.stringify(["Congestion Control"]))
    .field("courseId", String(otherCourse._id))
    .attach("file", await createPdf("Congestion control slows the sender down"), "notes.pdf");
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.courseNo, lab.courseNo);
  assert.equal(res.body.courseTitle, lab.courseTitle);
  assert.ok(await MaterialChunk.exists({ materialId: res.body._id }));
  // The topic goes to the material's own course, whatever courseId was sent
  assert.equal(await TopicTaxonomy.countDocuments({ course: lab._id }), 1);
  assert.equal(await TopicTaxonomy.countDocuments({ course: otherCourse._id }), 0);
  await Material.deleteOne({ _id: res.body._id });
});

test("topic lists and enrolment counts are for the course's teachers", async () => {
  await TopicTaxonomy.create({
    course: course._id,
    unitId: "u1",
    unitName: "Unit",
    topicId: "routing",
    topicName: "Routing",
    slug: "routing",
  });
  const expected = {
    anonymous: 401,
    student: 403,
    dropped: 403,
    outsider: 403,
    teacher: 200,
    coTeacher: 200,
    otherTeacher: 403,
    admin: 200,
  };
  assert.deepEqual(
    await statuses(everyone(), (u) => u.get(`/api/topic-tags/taxonomy/${course._id}`)),
    expected,
  );
  assert.deepEqual(
    await statuses(everyone(), (u) => u.get(`/api/enrollments/course/${course._id}/count`)),
    expected,
  );
});

test("joining needs the secret code, which students can't look up", async () => {
  const { courseCode } = await Course.findById(course._id);
  const joiner = await createUser();
  assert.equal(
    (await as(joiner).post("/api/enrollments/enroll", { courseCode: course.courseNo })).status,
    404,
  );

  const seen = await Promise.all([
    as(joiner).get("/api/courses"),
    as(joiner).get(`/api/courses/${course._id}`),
    as(student).get("/api/enrollments/my-courses"),
    as(student).get(`/api/announcements/course/${course._id}`),
  ]);
  for (const res of seen) {
    assert.equal(res.status, 200);
    assert.ok(!JSON.stringify(res.body).includes(courseCode));
  }

  assert.equal((await as(joiner).post("/api/enrollments/enroll", { courseCode })).status, 201);
  assert.equal((await as(joiner).get(`/api/materials/${material._id}`)).status, 200);
});
