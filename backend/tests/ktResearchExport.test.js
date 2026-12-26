// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { buildDataset } from "../synthetic/dataset.js";
import { buildResearchRows, toCsv, toLearningEvents } from "../utils/ktResearchExport.js";

const event = (student, day, rest = {}) => ({
  _id: `event${student}${day}`,
  student,
  course: "65f0c0ffee65f0c0ffee0001",
  topicId: "trees",
  questionId: "65f0c0ffee65f0c0ffee0002",
  sourceId: "65f0c0ffee65f0c0ffee0003",
  sourceType: "quiz",
  eventType: "question_attempt",
  isCorrect: true,
  normalizedScore: 1,
  difficulty: "easy",
  timeSpentSec: 12,
  hintUsed: false,
  eventTimestamp: new Date(Date.UTC(2026, 3, 10) + day * 24 * 60 * 60 * 1000),
  metadata: { name: "Jane Doe", email: "jane@example.com" },
  ...rest,
});

test("the export has no ids, names, emails or dates", () => {
  const csv = toCsv(
    buildResearchRows([event("65f0c0ffee65f0c0ffee0009", 0), event("65f0c0ffee65f0c0ffee0008", 2)]),
  );
  assert.doesNotMatch(csv, /65f0|jane|@|2026/i);
  assert.match(csv, /student-0001/);
  assert.match(csv, /student-0002/);
});

test("rows are in order, with days since the first result", () => {
  const rows = buildResearchRows([event("b", 3), event("a", 0), event("a", 1.5)]);
  assert.deepEqual(
    rows.map((row) => row.day),
    [0, 1.5, 3],
  );
  assert.equal(rows[0].student, rows[1].student);
  assert.equal(rows[1].topic_attempts_total_before, 1);
});

test("the new names don't follow the order of the results", () => {
  const events = Array.from({ length: 200 }, (_, i) => event(`s${i}`, i));
  const inOrder = buildResearchRows(events).filter(
    (row, i) => row.student === `student-${String(i + 1).padStart(4, "0")}`,
  );
  assert.ok(inOrder.length < 50);
});

test("events without a right or wrong answer are left out, and synthetic ones on request", () => {
  const events = [
    event("a", 0),
    event("a", 1, { eventType: "material_open", isCorrect: null }),
    event("made-up", 2),
  ];
  const syntheticUserIds = new Set(["made-up"]);
  assert.deepEqual(
    buildResearchRows(events, { syntheticUserIds }).map((row) => row.synthetic),
    [0, 1],
  );
  assert.equal(buildResearchRows(events, { syntheticUserIds, excludeSynthetic: true }).length, 1);
});

test("text is quoted and can't start a formula", () => {
  const csv = toCsv([{ a: 'x, "y"', b: "=1+1", c: -2, d: null }]);
  assert.equal(csv, `a,b,c,d\n"x, ""y""",'=1+1,-2,\n`);
});

test("a seed gives the same file each time, marked as synthetic", () => {
  const make = () => {
    const dataset = buildDataset({ seed: "7", students: 5 });
    const rows = buildResearchRows(toLearningEvents(dataset), { keepOrder: true });
    return { dataset, rows };
  };
  const { dataset, rows } = make();
  assert.equal(toCsv(rows), toCsv(make().rows));
  assert.ok(rows.every((row) => row.synthetic === 1));
  assert.equal(
    rows.length,
    dataset.learners.flatMap((l) => l.enrollments.flatMap((e) => e.results)).length,
  );
});
