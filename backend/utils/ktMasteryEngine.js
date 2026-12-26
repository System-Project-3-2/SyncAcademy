// SPDX-License-Identifier: MIT
/**
 * The mastery score of a topic: a weighted average of a student's results.
 *
 *   mastery = (priorWeight * priorMean + sum(w * s)) / (priorWeight + sum(w))
 *
 * s is the score of one result, from 0 to 1. w halves with every `halfLife` newer
 * quizzes or assignments on the topic. Pure functions, without a database.
 */
import { MASTERY } from "../config/masteryConfig.js";

export const clamp01 = (value) => Math.max(0, Math.min(1, Number(value ?? 0)));

export const RESULT_EVENTS = ["question_attempt", "assignment_attempt"];

const scoreOf = (event) => {
  if (Number.isFinite(event.normalizedScore)) return clamp01(event.normalizedScore);
  return typeof event.isCorrect === "boolean" ? Number(event.isCorrect) : null;
};

/** The questions of one quiz share a source and a time. */
const assessmentKey = (event) =>
  `${event.sourceId || ""}|${new Date(event.eventTimestamp).getTime()}`;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const round4 = (value) => Number(value.toFixed(4));

/**
 * @param {Array<object>} events - Learning events of one student on one topic, in any order.
 *   Events without a score, such as opening a material, are ignored.
 * @returns {{mastery: number, confidence: number, evidence: number, stats: object,
 *   results: Array<{event: object, score: number, weight: number, contribution: number}>}}
 *   `evidence` is the total weight of the results. `confidence` is the share of the score
 *   that comes from results instead of the prior. The contributions add up to
 *   mastery - priorMean. Results are ordered from old to new.
 */
export const scoreTopic = (events, parameters = {}) => {
  const { priorMean, priorWeight, halfLife, maxPerAssessment } = { ...MASTERY, ...parameters };

  const scored = events
    .filter((event) => RESULT_EVENTS.includes(event.eventType) && scoreOf(event) !== null)
    .map((event) => ({
      event,
      score: scoreOf(event),
      time: new Date(event.eventTimestamp).getTime(),
    }))
    .sort((a, b) => a.time - b.time);

  const sizes = new Map();
  for (const { event } of scored) {
    const key = assessmentKey(event);
    sizes.set(key, (sizes.get(key) || 0) + 1);
  }
  // Results of the same moment are equally old
  const times = [...new Set(scored.map((result) => result.time))];
  const age = new Map(times.map((time, i) => [time, times.length - 1 - i]));

  const weighted = scored.map((result) => {
    const size = sizes.get(assessmentKey(result.event));
    const recency = 0.5 ** (age.get(result.time) / halfLife);
    return { ...result, weight: (recency * Math.min(size, maxPerAssessment)) / size };
  });

  const evidence = weighted.reduce((sum, result) => sum + result.weight, 0);
  const total = priorWeight + evidence;
  const results = weighted.map(({ event, score, weight }) => ({
    event,
    score,
    weight,
    contribution: (weight * (score - priorMean)) / total,
  }));

  return {
    mastery: clamp01(priorMean + results.reduce((sum, r) => sum + r.contribution, 0)),
    confidence: clamp01(evidence / total),
    evidence,
    stats: {
      attempts: results.length,
      correctAttempts: results.filter((r) => r.event.isCorrect).length,
      averageScore: results.length ? round4(mean(results.map((r) => r.score))) : 0,
      avgTimeSec: results.length
        ? round4(mean(results.map((r) => Number(r.event.timeSpentSec || 0))))
        : 0,
    },
    results,
  };
};

export const deriveWeaknessReasonCodes = ({ masteryScore, confidence, stats = {} }) => {
  const reasons = [];
  if (clamp01(masteryScore) <= 0.45) reasons.push("LOW_MASTERY");
  if ((stats.attempts || 0) < 3) reasons.push("LOW_HISTORY");
  if ((stats.avgTimeSec || 0) >= 75) reasons.push("SLOW_RESPONSE_TIME");
  if ((stats.correctAttempts || 0) === 0 && (stats.attempts || 0) > 0)
    reasons.push("NO_CORRECT_ATTEMPT");
  if (confidence < 0.5) reasons.push("LOW_CONFIDENCE");
  return reasons;
};
