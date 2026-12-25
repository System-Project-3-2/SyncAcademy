// SPDX-License-Identifier: MIT
/** Assignments, submissions, grading and results. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  api,
  as,
  Assignment,
  createCourse,
  createUser,
  enroll,
  sentEmails,
  Submission,
  waitUntil,
} from "./setup.js";

const DAY = 24 * 60 * 60 * 1000;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "assignment-test-"));
process.env.STORAGE_PROVIDER = "local";
process.env.LOCAL_STORAGE_DIR = folder;
after(() => fs.rmSync(folder, { recursive: true, force: true }));

let teacher, otherTeacher, student, classmate, outsider, course;

before(async () => {
  [teacher, otherTeacher, student, classmate, outsider] = await Promise.all(
    ["teacher", "teacher", "student", "student", "student"].map((role) => createUser(role)),
  );
  course = await createCourse(teacher);
  await enroll(student, course);
  await enroll(classmate, course);
});

const create = (fields = {}) =>
  Assignment.create({
    course: course._id,
    createdBy: teacher._id,
    title: "Homework",
    totalMarks: 10,
    ...fields,
  });
const submitFile = (user, assignment, content) =>
  as(user)
    .post(`/api/assignments/${assignment._id}/submit`)
    .attach("file", Buffer.from(content), "answer.pdf");
const download = async (url) => (await api.get(new URL(url).pathname)).body.toString();

test("a teacher creates, edits and deletes an assignment", async () => {
  const post = (user) =>
    as(user)
      .post("/api/assignments")
      .field("courseId", String(course._id))
      .field("title", "Lab 1")
      .field("totalMarks", "20")
      .attach("attachments", Buffer.from("the task"), "task.pdf");
  assert.equal((await post(student)).status, 403);
  assert.equal((await post(otherTeacher)).status, 403);
  assert.equal((await as(teacher).post("/api/assignments", { courseId: course._id })).status, 400);

  const { status, body } = await post(teacher);
  assert.equal(status, 201);
  assert.equal(body.totalMarks, 20);
  assert.equal(await download(body.attachments[0].fileUrl), "the task");
  await waitUntil(() =>
    sentEmails.some((mail) => mail.to === student.email && /Lab 1/.test(mail.text)),
  );

  const url = `/api/assignments/${body._id}`;
  assert.equal((await as(otherTeacher).put(url, { title: "x" })).status, 403);
  const edited = (
    await as(teacher).put(url, { title: "Lab 2", dueDate: "2030-01-01", isPublished: false })
  ).body;
  assert.equal(edited.title, "Lab 2");
  assert.equal(edited.totalMarks, 20);
  assert.equal((await as(student).get(url)).status, 404, "drafts are hidden from students");
  assert.equal((await as(outsider).get(url)).status, 403);
  assert.equal((await as(teacher).get(url)).status, 200);

  await submitFile(student, body, "my answer");
  assert.equal((await as(otherTeacher).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal((await as(teacher).get(url)).status, 404);
  assert.equal(await Submission.countDocuments({ assignment: body._id }), 0);
});

test("only a disallowed file type is refused", async () => {
  const assignment = await create();
  const res = await as(student)
    .post(`/api/assignments/${assignment._id}/submit`)
    .attach("file", Buffer.from("x"), "virus.exe");
  assert.equal(res.status, 400);
  assert.match(res.body.message, /allowed/);
});

test("a student submits, and may replace the file until results are out", async () => {
  const assignment = await create({ dueDate: new Date(Date.now() + DAY) });
  assert.equal((await submitFile(outsider, assignment, "x")).status, 403);
  assert.equal((await submitFile(teacher, assignment, "x")).status, 403);

  const first = await submitFile(student, assignment, "version 1");
  assert.equal(first.status, 201);
  assert.equal(first.body.isLate, false);
  const second = await submitFile(student, assignment, "version 2");
  assert.equal(second.status, 200);
  assert.equal(await download(second.body.fileUrl), "version 2");
  assert.equal(await Submission.countDocuments({ assignment: assignment._id }), 1);

  const mine = (user) => as(user).get(`/api/assignments/${assignment._id}/my-submission`);
  assert.equal((await mine(student)).body.fileName, "answer.pdf");
  assert.equal((await mine(classmate)).body, null);

  await assignment.updateOne({ isResultPublished: true });
  assert.equal((await submitFile(student, assignment, "too late")).status, 403);
});

test("a draft assignment can't be answered", async () => {
  const assignment = await create({ isPublished: false });
  assert.equal((await submitFile(student, assignment, "x")).status, 404);
});

test("a refused late submission leaves the earlier file untouched", async () => {
  const assignment = await create({ dueDate: new Date(Date.now() + DAY) });
  await submitFile(student, assignment, "on time");
  await assignment.updateOne({ dueDate: new Date(Date.now() - DAY), allowLateSubmission: false });

  assert.equal((await submitFile(student, assignment, "late")).status, 403);
  const { body } = await as(student).get(`/api/assignments/${assignment._id}/my-submission`);
  assert.equal(await download(body.fileUrl), "on time");

  await assignment.updateOne({ allowLateSubmission: true });
  assert.equal((await submitFile(student, assignment, "late")).body.isLate, true);
});

test("grades stay hidden until the result is published", async () => {
  const assignment = await create();
  const { body: submission } = await submitFile(student, assignment, "answer");
  const url = `/api/assignments/${assignment._id}`;
  const grade = (user, body) => as(user).put(`${url}/submissions/${submission._id}/grade`, body);

  assert.equal((await as(student).get(`${url}/submissions`)).status, 403);
  assert.equal((await as(otherTeacher).get(`${url}/submissions`)).status, 403);
  assert.equal((await grade(teacher, {})).status, 400);
  assert.equal((await grade(teacher, { grade: 11 })).status, 400);
  assert.equal((await grade(teacher, { grade: 7, feedback: "Good" })).status, 200);
  assert.deepEqual((await as(teacher).get(`${url}/submissions`)).body.stats, {
    totalEnrolled: 2,
    totalSubmitted: 1,
    totalGraded: 1,
  });

  const seen = async () => ({
    grades: (await as(student).get("/api/assignments/my-grades")).body.find(
      (s) => s._id === submission._id,
    ),
    listed: (await as(student).get(`/api/assignments/course/${course._id}`)).body.assignments.find(
      (a) => a._id === String(assignment._id),
    ),
    dashboard: (await as(student).get("/api/stats/student")).body.performanceAnalytics.byCourse[0],
  });

  let view = await seen();
  assert.equal(view.grades.grade, null);
  assert.equal(view.grades.feedback, "");
  assert.equal(view.listed.submissionStatus, "submitted");
  assert.equal(view.listed.myGrade, undefined);
  assert.equal(view.dashboard.gradedAssignments, 0, "the dashboard must not give the grade away");
  assert.notEqual(view.dashboard.assignmentAverage, 70);

  assert.equal(
    (await as(otherTeacher).put(`${url}/publish-result`, { publish: true })).status,
    403,
  );
  assert.equal((await as(teacher).put(`${url}/publish-result`, { publish: true })).status, 200);
  view = await seen();
  assert.equal(view.grades.grade, 7);
  assert.equal(view.listed.myGrade, 7);
  assert.equal(view.dashboard.gradedAssignments, 1);
  assert.equal(view.dashboard.assignmentAverage, 70);
  await waitUntil(() =>
    sentEmails.some((mail) => mail.to === student.email && /Result Published/.test(mail.subject)),
  );
});

test("a marked script is shown only when the teacher allows it", async () => {
  const assignment = await create();
  const { body: submission } = await submitFile(student, assignment, "answer");
  const url = `/api/assignments/${assignment._id}/submissions/${submission._id}`;
  const upload = (user) =>
    as(user).put(`${url}/evaluate`).attach("evaluatedFile", Buffer.from("marked"), "m.pdf");
  assert.equal((await upload(otherTeacher)).status, 403);
  assert.equal((await as(teacher).put(`${url}/evaluate`)).status, 400);
  assert.equal((await upload(teacher)).status, 200);

  const seen = async () =>
    (await as(student).get(`/api/assignments/${assignment._id}/my-submission`)).body
      .evaluatedFileUrl;
  assert.equal(await seen(), "");
  assert.equal((await as(otherTeacher).put(`${url}/toggle-evaluated`, { show: true })).status, 403);
  assert.equal((await as(teacher).put(`${url}/toggle-evaluated`, { show: true })).status, 200);
  assert.equal(await download(await seen()), "marked");
  const missing = `/api/assignments/${assignment._id}/submissions/${student._id}/toggle-evaluated`;
  assert.equal((await as(teacher).put(missing, { show: true })).status, 404);
});

test("the result sheet is a PDF for the teacher", async () => {
  const assignment = await create({ dueDate: new Date() });
  const { body: submission } = await submitFile(student, assignment, "answer");
  await submitFile(classmate, assignment, "answer");
  await as(teacher).put(`/api/assignments/${assignment._id}/submissions/${submission._id}/grade`, {
    grade: 9,
  });

  const url = `/api/assignments/${assignment._id}/result-sheet`;
  assert.equal((await as(student).post(url)).status, 403);
  assert.equal((await as(otherTeacher).post(url)).status, 403);
  const res = await as(teacher).post(url);
  assert.equal(res.status, 200);
  assert.match(await download(res.body.resultSheetUrl), /^%PDF/);
});

test("a refused upload leaves nothing behind", async () => {
  const uploads = () => fs.readdirSync("uploads").length;
  const before = uploads();
  const assignment = await create();
  assert.equal((await submitFile(outsider, assignment, "x")).status, 403);
  await waitUntil(() => uploads() <= before);
});
