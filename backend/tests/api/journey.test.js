// SPDX-License-Identifier: MIT
/**
 * The main path through the whole system, using only what the website sends:
 * a teacher uploads notes and publishes a quiz; a student joins, searches,
 * takes the quiz, does badly on one topic and is recommended the notes on it.
 */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { api, createUser, lastCodeFor, PASSWORD } from "./setup.js";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "journey-test-"));
process.env.STORAGE_PROVIDER = "local";
process.env.LOCAL_STORAGE_DIR = folder;
after(() => fs.rmSync(folder, { recursive: true, force: true }));

const logIn = async (email, password) => {
  const { body } = await api.post("/api/auth/login").send({ email, password });
  assert.ok(body.token, body.message);
  const call = (method) => (url, data) => {
    const req = api[method](url).set("Authorization", `Bearer ${body.token}`);
    return data ? req.send(data) : req;
  };
  return {
    id: body.user._id || body.user.id,
    get: call("get"),
    post: call("post"),
    put: call("put"),
  };
};

test("from an uploaded lecture to a personal recommendation", async () => {
  // The teacher prepares a course
  const teacher = await logIn((await createUser("teacher")).email, PASSWORD);
  const course = (
    await teacher.post("/api/courses", { courseNo: "CSE-2100", courseTitle: "Data Structures" })
  ).body;
  const upload = async (file, topic) => {
    const res = await teacher
      .post("/api/materials/upload")
      .field("courseNo", course.courseNo)
      .field("type", "Lecture Notes")
      .field("title", `${topic} notes`)
      .field("newTopics", JSON.stringify([topic]))
      .attach("file", fileURLToPath(new URL(`../fixtures/${file}`, import.meta.url)));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body;
  };
  const heaps = await upload("heaps.pdf", "Heaps");
  const queues = await upload("queues.docx", "Queues");

  const ask = (topicId, n) => ({
    questionText: `Question ${n} about ${topicId}`,
    options: ["right", "wrong", "also wrong", "very wrong"],
    correctAnswer: 0,
    topicTags: [{ topicId }],
  });
  const questions = [1, 2, 3, 4].flatMap((n) => [ask("heaps", n), ask("queues", n)]);
  const quiz = (
    await teacher.post("/api/quizzes/manual", { courseId: course._id, title: "Quiz 1", questions })
  ).body;
  assert.equal(
    (await teacher.put(`/api/quizzes/${quiz._id}/publish`, { publish: true })).status,
    200,
  );

  // A student signs up, confirms the email and joins
  const email = "fresher@stud.kuet.ac.bd";
  const signUp = { name: "Fresher", email, password: "a-long-password", idNumber: "2107999" };
  assert.equal((await api.post("/api/auth/register").send(signUp)).status, 201);
  assert.equal(
    (await api.post("/api/auth/verify-otp").send({ email, otp: lastCodeFor(email) })).status,
    200,
  );
  const student = await logIn(email, signUp.password);
  assert.equal((await student.get(`/api/quizzes/${quiz._id}`)).status, 403);
  assert.equal(
    (await student.post("/api/enrollments/enroll", { courseCode: course.courseCode })).status,
    201,
  );

  // Searches and opens the file
  const [found] = (
    await student.post("/api/search", { query: "the queue serves the oldest element first" })
  ).body;
  assert.equal(found.materialId, queues._id);
  const { url } = (await student.get(`/api/materials/${found.materialId}/signed-url`)).body;
  assert.equal((await api.get(new URL(url).pathname)).status, 200);

  // Asks the tutor, which cites the same notes
  const answer = (
    await student.post("/api/chat", {
      message:
        "A queue serves the oldest element first, and printers use queues to order their jobs?",
    })
  ).body;
  assert.equal(answer.message.sources[0].title, "Queues notes");

  // Takes the quiz: every question on queues right, every question on heaps wrong
  const shown = (await student.get(`/api/quizzes/${quiz._id}`)).body;
  const answers = shown.questions.map((q, questionIndex) => ({
    questionIndex,
    selectedAnswer: q.options.indexOf(q.questionText.includes("queues") ? "right" : "wrong"),
  }));
  const { attempt } = (
    await student.post(`/api/quizzes/${quiz._id}/attempt`, {
      answers,
      questionOrder: shown.questionOrder,
      optionOrders: shown.optionOrders,
      startedAt: new Date(),
    })
  ).body;
  assert.equal(attempt.percentage, 50);

  // Is weak in heaps, and is sent to the notes on heaps
  const insights = (await student.get(`/api/kt/insights/${course._id}`)).body;
  assert.equal(insights.weakTopics.items[0].topicId, "heaps");
  assert.equal(insights.recommendations.items[0].materialId, heaps._id);
  const top = (await student.get(`/recommendations/${student.id}/${course._id}`)).body;
  assert.equal(top.recommendations[0].materialId, heaps._id);

  // The teacher sees the result
  assert.equal((await teacher.get(`/api/quizzes/${quiz._id}/results`)).body.stats.averageScore, 50);
});
