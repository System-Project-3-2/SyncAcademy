// SPDX-License-Identifier: MIT
/** Runs the application's own search code on the stored vectors. */
import { aiSettings } from "../../backend/config/aiConfig.js";
import {
  hasConfidentMatch,
  retrieve,
  STRATEGY_NAMES,
} from "../../backend/services/retrieval/index.js";
import { loadVectors, MODELS, useModel } from "./vectors.js";

export { STRATEGY_NAMES };
export const DEPTH = 10;

/** Values tried on the development questions. The first of each is the application's default. */
export const TUNING = {
  minSimilarity: { values: [0.4, 0.2, 0.5, 0.6], strategies: ["dense", "gated", "fusion"] },
  minTopScore: { values: [0.45, 0.3, 0.55, 0.65, 0.7], strategies: ["dense", "gated", "fusion"] },
  minOverlap: { values: [0.08, 0.2, 0.34], strategies: ["bm25", "gated", "fusion"] },
  fusionK: { values: [60, 10], strategies: ["fusion"] },
};

/** Shows results however weak the best one is. */
export const ALWAYS_SHOW = { minTopScore: 0 };

/** Every combination of the values that matter for a strategy, defaults first. */
export const tuningGrid = (strategy, except = []) =>
  Object.entries(TUNING)
    .filter(([name, { strategies }]) => strategies.includes(strategy) && !except.includes(name))
    .reduce(
      (grid, [name, { values }]) =>
        grid.flatMap((choice) => values.map((value) => ({ ...choice, [name]: value }))),
      [{}],
    );

/** @returns {(question: string, strategy: string, choice?: object) => Promise<string[]>} */
export const createSearch = (modelKey, passages, questions) => {
  const { library, embed } = loadVectors(modelKey, passages, questions);

  return async (question, strategy, choice = {}) => {
    useModel(modelKey);
    const { retrieval: settings, search } = aiSettings();
    settings.minSimilarity = choice.minSimilarity ?? settings.minSimilarity;
    settings.gate.minOverlap = choice.minOverlap ?? settings.gate.minOverlap;
    settings.gate.shortQueryMinOverlap = Math.max(
      settings.gate.shortQueryMinOverlap,
      settings.gate.minOverlap,
    );
    settings.fusion.k = choice.fusionK ?? settings.fusion.k;
    const { results } = await retrieve({
      queries: [question],
      strategy,
      settings,
      embed,
      loadLibrary: async () => library,
    });
    return hasConfidentMatch(results, choice.minTopScore ?? search.minTopScore)
      ? results.slice(0, DEPTH).map((passage) => passage.chunkId)
      : [];
  };
};

export const MODEL_KEYS = Object.keys(MODELS);
