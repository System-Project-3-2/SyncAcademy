// SPDX-License-Identifier: MIT
/**
 * Ranking metrics for one question.
 *
 * `ranking` lists passage IDs, best first. `grades` maps passage IDs to
 *   0 no help, 1 gives a part of the answer, 2 answers the question.
 * Grades 1 and 2 count as relevant. A passage without a grade counts as not relevant;
 * the report says how many there were.
 */

const isRelevant = (grades, id) => (grades.get(id) ?? 0) >= 1;
const relevantCount = (grades) => [...grades.values()].filter((grade) => grade >= 1).length;

/** Share of the first k places that hold a relevant passage. Empty places count against it. */
export const precisionAt = (k, ranking, grades) =>
  ranking.slice(0, k).filter((id) => isRelevant(grades, id)).length / k;

/** Share of all known relevant passages found in the first k places. */
export const recallAt = (k, ranking, grades) => {
  const total = relevantCount(grades);
  return total === 0
    ? null
    : ranking.slice(0, k).filter((id) => isRelevant(grades, id)).length / total;
};

/** 1 / place of the first relevant passage, or 0. */
export const reciprocalRank = (ranking, grades) => {
  const index = ranking.findIndex((id) => isRelevant(grades, id));
  return index === -1 ? 0 : 1 / (index + 1);
};

const gain = (values) =>
  values.reduce((sum, grade, i) => sum + (2 ** grade - 1) / Math.log2(i + 2), 0);

/** Discounted gain of the first k places, divided by that of the best possible order. */
export const ndcgAt = (k, ranking, grades) => {
  const best = gain([...grades.values()].sort((a, b) => b - a).slice(0, k));
  return best === 0 ? null : gain(ranking.slice(0, k).map((id) => grades.get(id) ?? 0)) / best;
};
