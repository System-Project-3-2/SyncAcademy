// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { buildFeatureRows, summarizeFeatureRows } from "../utils/ktFeaturePipeline.js";

const sampleEvents = [
  {
    student: "s1",
    course: "c1",
    topicId: "arrays",
    questionId: "q1",
    eventType: "question_attempt",
    sourceType: "quiz",
    isCorrect: true,
    normalizedScore: 1,
    difficulty: "easy",
    timeSpentSec: 20,
    hintUsed: false,
    eventTimestamp: "2026-04-10T10:00:00.000Z",
  },
  {
    student: "s1",
    course: "c1",
    topicId: "arrays",
    questionId: "q2",
    eventType: "question_attempt",
    sourceType: "quiz",
    isCorrect: false,
    normalizedScore: 0,
    difficulty: "medium",
    timeSpentSec: 60,
    hintUsed: true,
    eventTimestamp: "2026-04-10T10:05:00.000Z",
  },
  {
    student: "s1",
    course: "c1",
    topicId: "trees",
    questionId: "q3",
    eventType: "assignment_attempt",
    sourceType: "assignment",
    isCorrect: true,
    normalizedScore: 1,
    difficulty: "hard",
    timeSpentSec: 80,
    hintUsed: false,
    eventTimestamp: "2026-04-10T10:10:00.000Z",
  },
];

test("buildFeatureRows creates rolling feature rows", () => {
  const rows = buildFeatureRows(sampleEvents);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].topic_attempts_total_before, 0);
  assert.equal(rows[1].topic_attempts_total_before, 1);
  assert.equal(rows[1].topic_acc_last_3, 1);
  assert.equal(rows[2].topic_attempts_total_before, 0);
  assert.equal(rows[2].overall_attempts_total_before, 2);
});

test("summarizeFeatureRows returns expected counts", () => {
  const rows = buildFeatureRows(sampleEvents);
  const summary = summarizeFeatureRows(rows);
  assert.equal(summary.totalRows, 3);
  assert.equal(summary.uniqueStudents, 1);
  assert.equal(summary.uniqueTopics, 2);
});

test("synthetic rows are labelled in exports", () => {
  const [first, second, third] = sampleEvents;
  const rows = buildFeatureRows(
    [
      { ...first, metadata: { synthetic: true } },
      { ...second, student: "s2" },
      { ...third, student: "s3" },
    ],
    { syntheticUserIds: new Set(["s2"]) },
  );
  assert.deepEqual(Object.fromEntries(rows.map((row) => [row.studentId, row.synthetic])), {
    s1: 1,
    s2: 1,
    s3: 0,
  });
  assert.equal(summarizeFeatureRows(rows).syntheticRows, 2);
});

const answer = (student, minute, isCorrect, rest = {}) => ({
  ...sampleEvents[0],
  student,
  isCorrect,
  normalizedScore: Number(isCorrect),
  eventTimestamp: new Date(Date.UTC(2026, 3, 10, 10, minute)),
  ...rest,
});

test("history has only the same student and course", () => {
  const rows = buildFeatureRows([
    answer("s1", 0, true),
    answer("s2", 1, false),
    answer("s1", 2, true, { course: "c2" }),
    answer("s1", 3, true),
  ]);
  assert.deepEqual(
    rows.map((row) => row.overall_attempts_total_before),
    [0, 0, 0, 1],
  );
  assert.equal(rows[3].topic_acc_total_before, 1);
});

test("answers of the same quiz are not part of each other's history", () => {
  const rows = buildFeatureRows([
    answer("s1", 0, true),
    answer("s1", 5, false),
    answer("s1", 5, false),
    answer("s1", 9, true),
  ]);
  assert.deepEqual(
    rows.map((row) => row.topic_attempts_total_before),
    [0, 1, 1, 3],
  );
});

test("a row does not change with its own answer or with later ones", () => {
  const events = Array.from({ length: 12 }, (_, i) => answer("s1", i, i % 3 === 0));
  const changed = events.map((event, i) =>
    i < 6 ? event : { ...event, isCorrect: !event.isCorrect, normalizedScore: 0.5, hintUsed: true },
  );
  const features = (list) =>
    buildFeatureRows(list).map(({ label_nextCorrect: _label, ...row }) => row);
  assert.deepEqual(features(changed).slice(0, 7), features(events).slice(0, 7));
  assert.notDeepEqual(features(changed)[7], features(events)[7]);
});
