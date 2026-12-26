// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { predictFromEvents } from "../services/ktModelService.js";
import {
  explainMastery,
  summarizeActions,
  summarizeRecommendationDrivers,
} from "../utils/ktExplainability.js";

const events = [
  { eventType: "question_attempt", isCorrect: false, eventTimestamp: "2026-04-01T10:00:00Z" },
  { eventType: "question_attempt", isCorrect: true, eventTimestamp: "2026-04-02T10:00:00Z" },
  { eventType: "assignment_attempt", normalizedScore: 0.4, eventTimestamp: "2026-04-03T10:00:00Z" },
];
const row = { topicId: "arrays", ...predictFromEvents(events) };

test("the explanation adds up to the stored score", () => {
  const out = explainMastery({ row, events, topicName: "Arrays" });
  const sum = out.results.reduce((total, r) => total + r.contribution, out.startingScore);
  assert.ok(Math.abs(sum - out.masteryScore) < 0.0005, `${sum} is not ${out.masteryScore}`);
  assert.deepEqual(
    out.results.map((r) => r.action),
    [
      "Wrong quiz answer on Arrays",
      "Right quiz answer on Arrays",
      "Assignment graded 40% on Arrays",
    ],
  );
  assert.equal(explainMastery({ row, events, limit: 1 }).results.length, 1);
});

test("a score from another model isn't explained with this formula", () => {
  const out = explainMastery({ row: { ...row, modelVersion: "xgboost-1" }, events });
  assert.deepEqual([out.method, out.results], ["xgboost-1", []]);
});

test("actions are sorted by how much they changed the score", () => {
  const { increasedMastery, decreasedMastery } = summarizeActions([
    explainMastery({ row, events }),
  ]);
  assert.match(increasedMastery[0].action, /^Right/);
  assert.match(decreasedMastery[0].action, /^Wrong/);
  assert.equal(decreasedMastery.length, 2);
});

test("drivers are the average contribution of each topic", () => {
  const recommendation = (materialId, contributions) => ({
    materialId,
    topics: Object.entries(contributions).map(([topicName, contribution]) => ({
      topicName,
      contribution,
    })),
  });
  const { globalDrivers, local } = summarizeRecommendationDrivers([
    recommendation("m1", { Trees: 0.8, Arrays: 0.3 }),
    recommendation("m2", { Trees: 0.6 }),
  ]);
  assert.deepEqual(globalDrivers, [
    { driver: "Trees", meanContribution: 0.7 },
    { driver: "Arrays", meanContribution: 0.3 },
  ]);
  assert.equal(local.length, 2);
});
