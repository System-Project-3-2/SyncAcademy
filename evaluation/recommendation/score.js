// SPDX-License-Identifier: MIT
/** Scores every method on the students of one seed. Their mean is one sample. */
import { ndcgAt, precisionAt, reciprocalRank } from "../lib/metrics.js";
import { mean } from "../lib/statistics.js";
import { buildCases } from "./cases.js";
import { METHODS } from "./methods.js";

/** Materials on the two truly weakest topics are relevant; nDCG prefers the weakest. */
export const METRICS = {
  MRR: (ranking, { grades }) => reciprocalRank(ranking, grades),
  "P@3": (ranking, { grades }) => precisionAt(3, ranking, grades),
  "nDCG@5": (ranking, { grades }) => ndcgAt(5, ranking, grades),
  "Weakest topic first": (ranking, { grades }) => Number(grades.get(ranking[0]) === 2),
};

/**
 * @param {string} seed
 * @param {number} students
 * @param {{options?: object, parameters?: object}} condition - Options for buildCases(),
 *   and parameters of the mastery score that differ from the application's
 * @returns {Record<string, Record<string, number>>} The mean by method and metric
 */
export const scoreSeed = (seed, students, { options, parameters }) => {
  const cases = buildCases({ seed, students, ...options });
  return Object.fromEntries(
    Object.entries(METHODS).map(([method, { rank }]) => {
      const rankings = cases.map((student) => rank(student, parameters));
      return [
        method,
        Object.fromEntries(
          Object.entries(METRICS).map(([metric, score]) => [
            metric,
            mean(rankings.map((ranking, i) => score(ranking, cases[i]))),
          ]),
        ),
      ];
    }),
  );
};
