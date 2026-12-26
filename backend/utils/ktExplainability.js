// SPDX-License-Identifier: MIT
/**
 * Explains a mastery score with the numbers that produced it. The contributions of the
 * results add up exactly to the difference between the score and the neutral start.
 */
import { MASTERY, MASTERY_VERSION } from "../config/masteryConfig.js";
import { scoreTopic } from "./ktMasteryEngine.js";

const round4 = (value) => Number(Number(value || 0).toFixed(4));

const describeResult = ({ event, score }, topicName) => {
  if (event.eventType === "assignment_attempt") {
    return `Assignment graded ${Math.round(score * 100)}% on ${topicName}`;
  }
  return `${score >= 0.5 ? "Right" : "Wrong"} quiz answer on ${topicName}`;
};

/**
 * @param {object} input
 * @param {object} input.row - The stored mastery record
 * @param {Array<object>} input.events - The student's results on this topic
 * @param {number} [input.limit] - How many of the newest results to list
 */
export const explainMastery = ({ row, events, topicName = row.topicId, limit = 12 }) => {
  const explanation = {
    topicId: row.topicId,
    topicName,
    masteryScore: round4(row.masteryScore),
    confidence: round4(row.confidence),
    method: row.modelVersion,
    results: [],
  };
  // A score from another model has no such breakdown
  if (row.modelVersion !== MASTERY_VERSION) return explanation;

  const { evidence, results } = scoreTopic(events);
  return {
    ...explanation,
    startingScore: MASTERY.priorMean,
    startingWeight: MASTERY.priorWeight,
    evidence: round4(evidence),
    resultsUsed: results.length,
    results: results.slice(-limit).map((result) => ({
      timestamp: result.event.eventTimestamp,
      action: describeResult(result, topicName),
      score: round4(result.score),
      weight: round4(result.weight),
      contribution: round4(result.contribution),
    })),
  };
};

/** The results that raised and lowered the scores most. */
export const summarizeActions = (explanations = [], limit = 5) => {
  const results = explanations.flatMap((item) =>
    item.results.map((result) => ({ topicId: item.topicId, ...result })),
  );
  return {
    increasedMastery: results
      .filter((result) => result.contribution > 0)
      .sort((a, b) => b.contribution - a.contribution)
      .slice(0, limit),
    decreasedMastery: results
      .filter((result) => result.contribution < 0)
      .sort((a, b) => a.contribution - b.contribution)
      .slice(0, limit),
  };
};

/** The weak topics behind a list of recommendations, with their average contribution. */
export const summarizeRecommendationDrivers = (recommendations = []) => {
  const byTopic = new Map();
  for (const { topics } of recommendations) {
    for (const { topicName, contribution } of topics) {
      byTopic.set(topicName, [...(byTopic.get(topicName) || []), contribution]);
    }
  }
  return {
    local: recommendations.map(({ materialId, score, reason, reasonCodes, topics }) => ({
      materialId,
      score,
      reason,
      reasonCodes,
      topics,
    })),
    globalDrivers: [...byTopic]
      .map(([driver, values]) => ({
        driver,
        meanContribution: round4(values.reduce((sum, v) => sum + v, 0) / values.length),
      }))
      .sort((a, b) => b.meanContribution - a.meanContribution),
  };
};
