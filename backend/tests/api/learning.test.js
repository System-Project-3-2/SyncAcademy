// SPDX-License-Identifier: MIT
import test, { before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  as,
  Assignment,
  createCourse,
  createMaterial,
  createUser,
  enroll,
  LearningEvent,
  Quiz,
  Submission,
  TopicMastery,
  TopicTaxonomy,
  waitUntil,
} from "./setup.js";

let teacher, otherTeacher, student, outsider, admin, course, otherCourse, material, otherMaterial;

before(async () => {
  [teacher, otherTeacher, student, outsider, admin] = await Promise.all(
    ["teacher", "teacher", "student", "student", "admin"].map((role) => createUser(role)),
  );
  course = await createCourse(teacher);
  otherCourse = await createCourse(otherTeacher);
  material = await createMaterial(course, teacher, "Routing notes");
  otherMaterial = await createMaterial(otherCourse, otherTeacher, "Other notes");
  await enroll(student, course);
  await enroll(outsider, otherCourse);
  await TopicTaxonomy.create({
    course: course._id,
    unitId: "u1",
    unitName: "Unit",
    topicId: "routing",
    topicName: "Routing",
    slug: "routing",
  });
});

beforeEach(async () => {
  await Promise.all([LearningEvent.deleteMany({}), TopicMastery.deleteMany({})]);
});

const view = (fields = {}) => ({
  courseId: course._id,
  topicId: "routing",
  eventType: "material_view",
  materialId: material._id,
  ...fields,
});

test("students can report views and hints, but not results", async () => {
  const ok = await as(student).post(
    "/api/kt/events",
    view({
      isCorrect: true,
      normalizedScore: 1,
      rawScore: 100,
      student: outsider._id,
      sourceType: "quiz",
    }),
  );
  assert.equal(ok.status, 201);
  const saved = await LearningEvent.findById(ok.body._id).lean();
  assert.equal(String(saved.student), String(student._id));
  assert.deepEqual(
    [saved.isCorrect, saved.normalizedScore, saved.rawScore, saved.sourceType],
    [null, null, null, "material"],
  );
  assert.equal(
    (
      await as(student).post(
        "/api/kt/events",
        view({ eventType: "hint_used", materialId: undefined }),
      )
    ).status,
    201,
  );

  for (const eventType of ["question_attempt", "assignment_attempt", "constructor"]) {
    const res = await as(student).post(
      "/api/kt/events",
      view({
        eventType,
        isCorrect: true,
        normalizedScore: 1,
        difficulty: "easy",
        timeSpentSec: 1,
        hintUsed: false,
      }),
    );
    assert.equal(res.status, 400, eventType);
  }
});

test("events need access to the course and its material", async () => {
  assert.equal((await as(null).post("/api/kt/events", view())).status, 401);
  assert.equal((await as(teacher).post("/api/kt/events", view())).status, 403);
  assert.equal((await as(outsider).post("/api/kt/events", view())).status, 403);
  assert.equal(
    (await as(student).post("/api/kt/events", view({ materialId: otherMaterial._id }))).status,
    400,
  );

  const bulk = await as(student).post("/api/kt/events/bulk", {
    events: [
      view(),
      view({ eventType: "question_attempt", isCorrect: true }),
      view({ courseId: otherCourse._id }),
      null,
    ],
  });
  assert.equal(bulk.body.insertedCount, 1);
  assert.deepEqual(
    bulk.body.rejected.map((r) => r.index),
    [1, 2, 3],
  );
  const tooMany = await as(student).post("/api/kt/events/bulk", {
    events: Array(101).fill(view()),
  });
  assert.equal(tooMany.status, 400);
});

test("per-course mastery pages need enrolment", async () => {
  const calls = [
    ...["features", "mastery", "insights", "explainability", "weak-topics", "recommendations"].map(
      (page) => [page, (u) => u.get(`/api/kt/${page}/${course._id}`)],
    ),
    ["top3", (u) => u.get(`/api/kt/recommendations/${course._id}/top3`)],
    [
      "predict",
      (u) => u.post("/api/kt/predict/topic", { courseId: course._id, topicId: "routing" }),
    ],
    ["backfill", (u) => u.post(`/api/kt/backfill/${course._id}`, {})],
  ];
  for (const [name, call] of calls) {
    assert.equal((await call(as(null))).status, 401, name);
    assert.equal((await call(as(outsider))).status, 403, name);
    assert.equal((await call(as(student))).status, 200, name);
  }

  for (const prefix of ["", "/api/kt"]) {
    const url = (user) => `${prefix}/recommendations/${user._id}/${course._id}`;
    assert.equal((await as(student).get(url(student))).status, 200);
    assert.equal((await as(admin).get(url(student))).status, 200);
    assert.equal((await as(outsider).get(url(student))).status, 403);
    assert.equal((await as(outsider).get(url(outsider))).status, 403);
  }
});

test("a student without weak topics gets materials on the lowest one", async () => {
  const notes = await createMaterial(course, teacher, "Notes on routing");
  await notes.updateOne({ topicTags: [{ topicId: "routing", source: "manual", confidence: 1 }] });
  await createMaterial(course, teacher, "Newer and untagged");
  const learn = (attempts) =>
    TopicMastery.findOneAndUpdate(
      { student: student._id, course: course._id, topicId: "routing" },
      { masteryScore: 0.8, weaknessScore: 0.2, confidence: 0.6, stats: { attempts } },
      { upsert: true },
    );
  const recommended = async () =>
    (await as(student).get(`/recommendations/${student._id}/${course._id}`)).body;

  await learn(3);
  assert.equal((await recommended()).recommendations[0].matchScore, 0, "too few results");
  await learn(4);
  const { recommendations, weakTopics } = await recommended();
  assert.deepEqual(
    recommendations.map((item) => [item.materialId, item.matchScore]),
    [[String(notes._id), 0.2]],
  );
  assert.deepEqual(weakTopics, [], "it isn't called weak");
  await notes.deleteOne();
});

test("a dismissed material stays away until the student brings it back", async () => {
  const add = (title, confidence) =>
    createMaterial(course, teacher, title, {
      title,
      topicTags: [{ topicId: "routing", source: "manual", confidence }],
    });
  const first = await add("First choice", 1);
  const second = await add("Second choice", 0.6);
  const classmate = await createUser("student");
  await enroll(classmate, course);
  for (const person of [student, classmate]) {
    await TopicMastery.create({
      student: person._id,
      course: course._id,
      topicId: "routing",
      masteryScore: 0.2,
      weaknessScore: 0.8,
      stats: { attempts: 4 },
    });
  }
  const insights = async (person = student) =>
    (await as(person).get(`/api/kt/insights/${course._id}?topN=1`)).body;
  const shown = async (person) =>
    (await insights(person)).recommendations.items.map((item) => item.title);
  const act = async (recommendationAction, target = first) => {
    const event = view({ materialId: target._id, metadata: { recommendationAction } });
    assert.equal((await as(student).post("/api/kt/events", event)).status, 201);
  };

  const before = await insights();
  assert.deepEqual(before.recommendations.dismissed, []);
  assert.deepEqual(await shown(), ["First choice"]);

  await act("dismiss");
  await act("open");
  assert.deepEqual(await shown(), ["Second choice"], "the next best one takes its place");
  const after = await insights();
  assert.deepEqual(after.recommendations.dismissed, [
    { materialId: String(first._id), title: "First choice", type: first.type, topicId: "routing" },
  ]);
  assert.deepEqual(after.masterySummary, before.masterySummary, "mastery is the same");
  assert.deepEqual(await shown(classmate), ["First choice"], "others still get it");

  await act("dismiss", second);
  assert.deepEqual(await shown(), []);
  const { body } = await as(student).get(`/recommendations/${student._id}/${course._id}`);
  const newest = body.recommendations.map((item) => item.title);
  assert.ok(newest.length > 0);
  assert.ok(!newest.some((title) => title.endsWith("choice")), "nor among the newest ones");

  await act("restore");
  assert.deepEqual(await shown(), ["First choice"]);
  await Promise.all([first.deleteOne(), second.deleteOne()]);
});

const createQuiz = (fields = {}) =>
  Quiz.create({
    course: course._id,
    createdBy: teacher._id,
    title: "Quiz",
    isPublished: true,
    totalQuestions: 2,
    questions: [1, 2].map((n) => ({
      questionText: `Question ${n}`,
      options: ["a", "b", "c", "d"],
      correctAnswer: n,
      topicTags: [{ topicId: "routing", source: "manual", confidence: 1 }],
    })),
    ...fields,
  });

test("a quiz attempt is scored and recorded by the server", async () => {
  const quiz = await createQuiz();
  const body = {
    answers: [
      { questionIndex: 0, selectedAnswer: 1 },
      { questionIndex: 1, selectedAnswer: 0 },
    ],
  };
  assert.equal((await as(outsider).post(`/api/quizzes/${quiz._id}/attempt`, body)).status, 403);

  const res = await as(student).post(`/api/quizzes/${quiz._id}/attempt`, body);
  assert.ok(res.status < 300, JSON.stringify(res.body));
  assert.equal(res.body.attempt.score, 1);
  const events = await LearningEvent.find({ student: student._id }).lean();
  assert.deepEqual(events.map((e) => e.isCorrect).sort(), [false, true]);
  assert.ok(await TopicMastery.exists({ student: student._id, topicId: "routing" }));
});

test("a shuffled quiz is scored in its original order", async () => {
  const quiz = await createQuiz();
  const res = await as(student).post(`/api/quizzes/${quiz._id}/attempt`, {
    questionOrder: [1, 0],
    optionOrders: [
      [3, 2, 1, 0],
      [0, 1, 2, 3],
    ],
    answers: [
      { questionIndex: 0, selectedAnswer: 1 },
      { questionIndex: 1, selectedAnswer: 1 },
    ],
  });
  assert.equal(res.body.attempt?.score, 2, JSON.stringify(res.body));
});

test("repeating a question can't raise a score", async () => {
  const quiz = await createQuiz();
  const straight = [
    [0, 1, 2, 3],
    [0, 1, 2, 3],
  ];
  const right = { questionIndex: 0, selectedAnswer: 1 };
  for (const body of [
    { answers: [right, right] },
    {
      answers: [right, { questionIndex: 1, selectedAnswer: 1 }],
      questionOrder: [0, 0],
      optionOrders: straight,
    },
    {
      answers: [right],
      questionOrder: [0, 1],
      optionOrders: [
        [1, 1, 1, 1],
        [0, 1, 2, 3],
      ],
    },
    { answers: [{ questionIndex: 7, selectedAnswer: 1 }] },
  ]) {
    assert.equal((await as(student).post(`/api/quizzes/${quiz._id}/attempt`, body)).status, 400);
  }
});

test("a grade affects mastery only while its result is published", async () => {
  const assignment = await Assignment.create({
    course: course._id,
    createdBy: teacher._id,
    title: "Routing homework",
    description: "Routing",
    dueDate: new Date(Date.now() + 86400000),
    totalMarks: 10,
    isPublished: true,
  });
  const submission = await Submission.create({
    assignment: assignment._id,
    student: student._id,
    textContent: "routing answer",
  });
  const grade = (user, value) =>
    as(user).put(`/api/assignments/${assignment._id}/submissions/${submission._id}/grade`, {
      grade: value,
    });
  const publish = (value) =>
    as(teacher).put(`/api/assignments/${assignment._id}/publish-result`, { publish: value });
  const attempts = () =>
    LearningEvent.find({ student: student._id, eventType: "assignment_attempt" }).lean();

  assert.equal((await grade(otherTeacher, 2)).status, 403);
  assert.equal((await grade(teacher, "abc")).status, 400);
  assert.equal((await grade(teacher, 2)).status, 200);

  assert.deepEqual(await attempts(), []);
  for (const page of ["mastery", "insights", "features", "explainability", "recommendations"]) {
    const res = await as(student).get(`/api/kt/${page}/${course._id}`);
    assert.doesNotMatch(JSON.stringify(res.body), /"topicId":"routing"/, page);
  }
  assert.equal(
    (await as(student).get(`/api/assignments/${assignment._id}/my-submission`)).body.grade,
    null,
  );

  assert.equal((await publish(true)).status, 200);
  await waitUntil(async () => TopicMastery.exists({ student: student._id, topicId: "routing" }));
  assert.deepEqual(
    (await attempts()).map((e) => e.rawScore),
    [2],
  );

  await grade(teacher, 9);
  assert.deepEqual(
    (await attempts()).map((e) => e.rawScore),
    [9],
  );

  assert.equal((await publish(false)).status, 200);
  assert.deepEqual(await attempts(), []);
  assert.equal(await TopicMastery.exists({ student: student._id, topicId: "routing" }), null);
});
