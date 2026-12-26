// SPDX-License-Identifier: MIT
/** Creating, publishing, scheduling and taking quizzes. The model's replies are fake. */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import {
  as,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  fakeModel,
  Material,
  modelPrompts,
  Quiz,
  waitUntil,
} from "./setup.js";

const HOUR = 60 * 60 * 1000;
const NOTES =
  "A binary search tree keeps smaller keys in the left subtree and larger keys in the right subtree.";
let teacher, otherTeacher, student, outsider, course;

before(async () => {
  [teacher, otherTeacher, student, outsider] = await Promise.all(
    ["teacher", "teacher", "student", "student"].map((role) => createUser(role)),
  );
  course = await createCourse(teacher);
  await enroll(student, course);
  await createMaterial(course, teacher, NOTES);
});

const question = (fields = {}) => ({
  questionText: "Where are smaller keys in a binary search tree?",
  options: ["Left", "Right", "Root", "Nowhere"],
  correctAnswer: 0,
  explanation: "Smaller keys go left.",
  ...fields,
});
const createQuiz = async (
  fields = {},
  questions = [question(), question({ questionText: "Second?", correctAnswer: 1 })],
) =>
  (
    await as(teacher).post("/api/quizzes/manual", {
      courseId: course._id,
      title: "Trees",
      questions,
      ...fields,
    })
  ).body;
const publish = (quiz, value = true) =>
  as(teacher).put(`/api/quizzes/${quiz._id}/publish`, { publish: value });

test("a manual quiz must be complete", async () => {
  const post = (user, body) =>
    as(user).post("/api/quizzes/manual", { courseId: course._id, title: "Q", ...body });
  assert.equal((await post(student, { questions: [question()] })).status, 403);
  assert.equal((await post(otherTeacher, { questions: [question()] })).status, 403);
  for (const questions of [
    undefined,
    [],
    [question({ questionText: " " })],
    [question({ options: ["a", "b", "c"] })],
    [question({ options: ["a", "b", "c", " "] })],
    [question({ correctAnswer: 4 })],
    [question({ correctAnswer: "x" })],
  ]) {
    assert.equal((await post(teacher, { questions })).status, 400, JSON.stringify(questions));
  }
  assert.equal((await post(teacher, { title: "", questions: [question()] })).status, 400);
  const quiz = await createQuiz({ timeLimit: "10" });
  assert.equal(quiz.isPublished, false);
  assert.equal(quiz.timeLimit, 10);
  assert.equal(quiz.totalQuestions, 2);
});

test("students see a quiz once it is published, without the answers", async () => {
  const quiz = await createQuiz();
  const listed = async () =>
    (await as(student).get(`/api/quizzes/course/${course._id}`)).body.some(
      (q) => q._id === quiz._id,
    );
  assert.equal((await as(student).get(`/api/quizzes/${quiz._id}`)).status, 404);
  assert.equal(await listed(), false);
  assert.equal(
    (await as(student).post(`/api/quizzes/${quiz._id}/attempt`, { answers: [] })).status,
    400,
  );

  assert.equal(
    (await as(otherTeacher).put(`/api/quizzes/${quiz._id}/publish`, { publish: true })).status,
    403,
  );
  assert.equal((await publish(quiz)).status, 200);
  assert.equal(await listed(), true);
  await waitUntil(async () =>
    (await as(student).get("/api/notifications")).body.data.some(
      (n) => n.type === "quiz_published",
    ),
  );

  const { body } = await as(student).get(`/api/quizzes/${quiz._id}`);
  assert.equal(body.questions.length, 2);
  assert.doesNotMatch(
    JSON.stringify(body.questions),
    /correctAnswer|explanation|topicTags|sourceChunk/,
  );
  assert.deepEqual(
    (await as(student).get(`/api/quizzes/${quiz._id}`)).body.questionOrder,
    body.questionOrder,
  );
  assert.equal((await as(outsider).get(`/api/quizzes/${quiz._id}`)).status, 403);
  assert.equal((await as(outsider).get(`/api/quizzes/course/${course._id}`)).status, 403);
  assert.equal(
    (await as(teacher).get(`/api/quizzes/${quiz._id}`)).body.questions[0].correctAnswer,
    0,
  );

  await publish(quiz, false);
  assert.equal(await listed(), false);
});

test("a schedule opens and closes a quiz", async () => {
  const quiz = await createQuiz();
  const schedule = (user, from, until) =>
    as(user).put(`/api/quizzes/${quiz._id}/schedule`, {
      scheduledAt: from && new Date(Date.now() + from),
      availableUntil: until && new Date(Date.now() + until),
    });
  assert.equal((await schedule(otherTeacher, HOUR)).status, 403);
  assert.equal((await schedule(teacher, 2 * HOUR, HOUR)).status, 400);
  assert.equal(
    (await as(teacher).put(`/api/quizzes/${quiz._id}/schedule`, { scheduledAt: "soon" })).status,
    400,
  );

  const take = async () => {
    const { body } = await as(student).get(`/api/quizzes/${quiz._id}`);
    const attempt = await as(student).post(`/api/quizzes/${quiz._id}/attempt`, { answers: [] });
    return [body.scheduleStatus, body.questions.length, attempt.status];
  };
  await schedule(teacher, HOUR, 2 * HOUR);
  assert.deepEqual(await take(), ["upcoming", 0, 400]);
  await schedule(teacher, -2 * HOUR, -HOUR);
  assert.deepEqual(await take(), ["expired", 0, 400]);
  await schedule(teacher, -HOUR, HOUR);
  assert.deepEqual(await take(), ["available", 2, 201]);
});

test("a quiz is taken once, and the teacher sees the result", async () => {
  const quiz = await createQuiz();
  await publish(quiz);
  const url = `/api/quizzes/${quiz._id}`;
  const { body: shown } = await as(student).get(url);

  // Answer as the browser does: pick the displayed option that is right for the first original question
  const position = shown.questions.findIndex((q) => q.questionText.startsWith("Where"));
  const answers = [
    { questionIndex: position, selectedAnswer: shown.questions[position].options.indexOf("Left") },
  ];
  const order = { questionOrder: shown.questionOrder, optionOrders: shown.optionOrders };
  assert.equal(
    (await as(student).post(`${url}/attempt`, order)).status,
    400,
    "answers are required",
  );
  const done = await as(student).post(`${url}/attempt`, { answers, ...order });
  assert.equal(done.status, 201);
  assert.equal(done.body.attempt.score, 1);
  assert.equal(done.body.attempt.percentage, 50, "a skipped question counts as wrong");
  assert.equal(
    (await as(student).post(`${url}/attempt`, { answers })).status,
    400,
    "only one attempt",
  );

  assert.ok((await as(student).get(url)).body.myAttempt);
  const listed = (await as(student).get(`/api/quizzes/course/${course._id}`)).body.find(
    (q) => q._id === quiz._id,
  );
  assert.deepEqual([listed.attemptStatus, listed.myPercentage], ["completed", 50]);
  assert.ok(
    (await as(student).get("/api/quizzes/my-attempts")).body.some((a) => a.quiz._id === quiz._id),
  );

  assert.equal((await as(student).get(`${url}/results`)).status, 403);
  assert.equal((await as(otherTeacher).get(`${url}/results`)).status, 403);
  const results = (await as(teacher).get(`${url}/results`)).body;
  assert.deepEqual(results.stats, {
    totalAttempts: 1,
    averageScore: 50,
    highestScore: 50,
    lowestScore: 50,
  });
  assert.equal(results.attempts[0].student.email, student.email);
  const created = (await as(teacher).get("/api/quizzes/my-created")).body.find(
    (q) => q._id === quiz._id,
  );
  assert.equal(created.attemptCount, 1);
});

test("a quiz is edited and deleted by its teacher only", async () => {
  const quiz = await createQuiz();
  const url = `/api/quizzes/${quiz._id}`;
  assert.equal((await as(otherTeacher).put(url, { title: "x" })).status, 403);
  const edited = (
    await as(teacher).put(url, { title: "New", timeLimit: 5, questions: [question()] })
  ).body;
  assert.deepEqual([edited.title, edited.timeLimit, edited.totalQuestions], ["New", 5, 1]);
  assert.equal(
    (await as(teacher).put(url, { questions: [question({ options: ["a"] })] })).status,
    400,
  );
  assert.equal((await as(otherTeacher).delete(url)).status, 403);
  assert.equal((await as(teacher).delete(url)).status, 200);
  assert.equal((await as(teacher).get(url)).status, 404);
});

const generate = (reply, fields = {}) => {
  fakeModel.quizReply = reply;
  return as(teacher).post("/api/quizzes/generate", {
    courseId: course._id,
    title: "AI quiz",
    numQuestions: 1,
    ...fields,
  });
};

test("a generated quiz is a draft made from the course's text", async () => {
  modelPrompts.length = 0;
  const res = await generate(JSON.stringify({ questions: [question()] }), { difficulty: "hard" });
  assert.equal(res.status, 201);
  assert.match(modelPrompts[0], /smaller keys in the left subtree/);
  assert.match(modelPrompts[0], /difficulty: hard/);
  assert.equal(res.body.isPublished, false);
  const [saved] = res.body.questions;
  assert.equal(saved.questionText, question().questionText);
  assert.equal(saved.difficulty, "hard");
  assert.ok(NOTES.startsWith(saved.sourceChunk));
  assert.equal((await generate("{}", { title: "" })).status, 400);
});

test("imperfect model replies are repaired", async () => {
  const good = JSON.stringify(question());
  const replies = {
    "wrapped in text": `Sure! Here it is:\n\`\`\`json\n{"questions":[${good}]}\n\`\`\``,
    "a single question": good,
    "cut off in the second question": `{"questions":[${good},{"questionText":"Where is the lar`,
    "missing the closing brackets": `{"questions":[${good.slice(0, -1)}`,
  };
  for (const [name, reply] of Object.entries(replies)) {
    const res = await generate(reply);
    assert.equal(res.status, 201, name);
    assert.equal(res.body.questions[0].questionText, question().questionText, name);
    assert.deepEqual(res.body.questions[0].options, question().options, name);
  }
});

test("unusable or unrelated questions are refused", async () => {
  const count = await Quiz.countDocuments();
  const unrelated = question({ questionText: "Which planet orbits closest around Jupiter?" });
  for (const reply of [
    "I can't do that",
    JSON.stringify({ questions: [] }),
    JSON.stringify({ questions: [question({ options: ["a", "b"] })] }),
    JSON.stringify({ questions: [unrelated] }),
  ]) {
    const res = await generate(reply);
    assert.equal(res.status, 502, reply);
    assert.match(res.body.message, /Could not generate/);
  }
  assert.equal(await Quiz.countDocuments(), count);
  const empty = await createCourse(teacher);
  assert.equal((await generate("{}", { courseId: empty._id })).status, 400);
});

test("questions get the topic of their material, or are flagged for the teacher", async () => {
  const lab = await createCourse(teacher);
  const material = await createMaterial(lab, teacher, NOTES, {
    topicTags: [{ topicId: "search-trees", confidence: 0.8, source: "manual" }],
  });
  const reply = JSON.stringify({ questions: [question()] });
  const [tagged] = (await generate(reply, { courseId: lab._id })).body.questions;
  assert.equal(tagged.sourceMaterial, String(material._id));
  assert.deepEqual(
    tagged.topicTags.map((tag) => [tag.topicId, tag.confidence, tag.source]),
    [["search-trees", 0.8, "auto"]],
  );

  await Material.updateOne({ _id: material._id }, { topicTags: [] });
  const { body: quiz } = await generate(reply, { courseId: lab._id });
  assert.deepEqual(quiz.questions[0].topicTags, []);
  const published = await as(teacher).put(`/api/quizzes/${quiz._id}/publish`, { publish: true });
  assert.deepEqual(published.body.validationWarning.missingQuestionIndexes, [0]);
  assert.equal(await Quiz.countDocuments({ "questions.topicTags.topicId": /unknown/ }), 0);
});
