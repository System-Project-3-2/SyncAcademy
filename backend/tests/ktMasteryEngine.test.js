// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { MASTERY } from "../config/masteryConfig.js";
import { deriveWeaknessReasonCodes, scoreTopic } from "../utils/ktMasteryEngine.js";

const DAY = 24 * 60 * 60 * 1000;
const result = (day, score, fields = {}) => ({
  eventType: "question_attempt",
  sourceId: `quiz-${day}`,
  normalizedScore: score,
  isCorrect: score >= 0.5,
  eventTimestamp: new Date(day * DAY),
  ...fields,
});
const repeat = (count, score) => Array.from({ length: count }, (_, day) => result(day, score));
const masteryOf = (events) => scoreTopic(events).mastery;
const closeTo = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("a student without results is neutral", () => {
  const { mastery, confidence, stats } = scoreTopic([]);
  assert.deepEqual([mastery, confidence, stats.attempts], [0.5, 0, 0]);
});

test("ten quizzes separate good from bad students, and one doesn't decide", () => {
  assert.ok(masteryOf(repeat(10, 1)) > 0.85);
  assert.ok(masteryOf(repeat(10, 0)) < 0.15);
  for (const score of [0, 1]) {
    const one = masteryOf(repeat(1, score));
    assert.ok(one > 0.25 && one < 0.75, `one answer gives ${one}`);
    const longQuiz = masteryOf(Array.from({ length: 30 }, () => result(1, score)));
    assert.ok(longQuiz > 0.19 && longQuiz < 0.81, `one long quiz gives ${longQuiz}`);
  }
});

test("the score follows the documented formula", () => {
  // The older result has the weight 0.5 ** (1 / halfLife)
  const old = 0.5 ** (1 / MASTERY.halfLife);
  const { priorMean, priorWeight } = MASTERY;
  const expected = (priorWeight * priorMean + old * 0.2 + 0.9) / (priorWeight + old + 1);
  closeTo(masteryOf([result(2, 0.9), result(1, 0.2)]), expected);
});

test("many results approach the real performance", () => {
  const share = masteryOf(Array.from({ length: 60 }, (_, day) => result(day, day % 4 ? 1 : 0)));
  assert.ok(Math.abs(share - 0.75) < 0.06, String(share));
});

test("newer results count more", () => {
  const improving = [...repeat(5, 0), ...Array.from({ length: 5 }, (_, i) => result(5 + i, 1))];
  const declining = [...repeat(5, 1), ...Array.from({ length: 5 }, (_, i) => result(5 + i, 0))];
  assert.ok(masteryOf(improving) > 0.5 && masteryOf(declining) < 0.5);
});

test("a grade counts as its fraction, not as passed or failed", () => {
  const grade = (score) => masteryOf([result(1, score, { eventType: "assignment_attempt" })]);
  assert.ok(grade(0.5) < grade(0.7) && grade(0.7) < grade(1));
  closeTo(grade(0.5), 0.5);
});

test("events without a score are ignored", () => {
  const events = repeat(3, 1);
  const views = [{ eventType: "material_view", eventTimestamp: new Date() }];
  assert.deepEqual(scoreTopic([...views, ...events]), scoreTopic(events));
});

test("the contributions add up to the score", () => {
  const { mastery, results } = scoreTopic([...repeat(4, 1), ...repeat(3, 0.3)]);
  closeTo(
    results.reduce((sum, { contribution }) => sum + contribution, MASTERY.priorMean),
    mastery,
  );
});

test("reasons for a weak topic", () => {
  const reasons = deriveWeaknessReasonCodes({
    masteryScore: 0.3,
    confidence: 0.2,
    stats: { attempts: 2, avgTimeSec: 100, correctAttempts: 0 },
  });
  assert.deepEqual(reasons, [
    "LOW_MASTERY",
    "LOW_HISTORY",
    "SLOW_RESPONSE_TIME",
    "NO_CORRECT_ATTEMPT",
    "LOW_CONFIDENCE",
  ]);
  assert.deepEqual(
    deriveWeaknessReasonCodes({
      masteryScore: 0.9,
      confidence: 0.8,
      stats: { attempts: 9, avgTimeSec: 20, correctAttempts: 8 },
    }),
    [],
  );
});
