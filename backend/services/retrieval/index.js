// SPDX-License-Identifier: MIT
/**
 * The one place where chunks are ranked. Search, the tutor and the evaluation
 * scripts all call retrieve(), so what is evaluated is what users get.
 */
import { aiSettings } from "../../config/aiConfig.js";
import { UserFacingError } from "../../utils/aiErrors.js";
import { embeddingConfig, embedQuery } from "../embeddingServices.js";
import { loadPermittedChunks, toUnitVector } from "./chunkStore.js";
import { matchWords } from "./lexical.js";
import { STRATEGIES, STRATEGY_NAMES } from "./strategies.js";
import { isComparable, vectorBackend } from "./vectorBackends.js";

export { clearChunkCache, createLibrary, findMaterials, forgetMaterial } from "./chunkStore.js";
export { STRATEGY_NAMES } from "./strategies.js";
export { registerVectorBackend } from "./vectorBackends.js";

let lastWarnedCount = 0;

/** Vectors from different models can't be compared, so those chunks are left out. */
const checkEmbeddings = (library, embeddingModel, dimension) => {
  let total = 0;
  let outdated = 0;
  for (const { content } of library) {
    for (const chunk of content.chunks) {
      total += 1;
      if (!isComparable(chunk, embeddingModel, dimension)) outdated += 1;
    }
  }
  if (outdated > 0 && outdated === total) {
    throw new UserFacingError(
      "AI search is unavailable: the materials were prepared with a different embedding model. " +
        "An administrator must run 'npm run chunks:reembed' on the server.",
      503,
    );
  }
  if (outdated > 0 && outdated !== lastWarnedCount) {
    console.warn(
      `[Retrieval] ${outdated} of ${total} chunks were left out, because they come from another embedding model. Run 'npm run chunks:reembed'.`,
    );
  }
  lastWarnedCount = outdated;
  return outdated;
};

/**
 * @param {object} params
 * @param {string[]} params.queries - the question, then any sub-questions
 * @param {object} params.materialScope - Material query limiting what may be read, from buildMaterialScope()
 * @param {string} params.strategy - one of STRATEGY_NAMES
 * @param {object} [params.settings] - the `retrieval` part of aiSettings()
 * @param {Function} [params.loadLibrary] - evaluation only: where the chunks come from
 * @param {Function} [params.embed] - evaluation only: how a question becomes a vector
 * @returns {Promise<{results: Array<object>, outdatedChunks: number}>}
 *   results: every chunk that the strategy accepts, best first. `score` is what it was
 *   ranked by, `similarity` its cosine similarity (null if unknown), and `overlap` the
 *   share of the question's words it contains (null for "dense", which ignores words).
 */
export const retrieve = async ({
  queries,
  materialScope,
  strategy,
  settings = aiSettings().retrieval,
  loadLibrary = loadPermittedChunks,
  embed = embedQuery,
}) => {
  const chosen = Object.hasOwn(STRATEGIES, strategy) && STRATEGIES[strategy];
  if (!chosen) {
    throw new Error(
      `Unknown retrieval strategy "${strategy}". Use one of: ${STRATEGY_NAMES.join(", ")}`,
    );
  }

  const [library, queryVectors] = await Promise.all([
    loadLibrary(materialScope),
    chosen.usesVectors
      ? Promise.all(queries.map(async (query) => toUnitVector(await embed(query))))
      : [],
  ]);

  let dense = [];
  let outdatedChunks = 0;
  if (chosen.usesVectors) {
    const embeddingModel = embeddingConfig().vectorModel;
    outdatedChunks = checkEmbeddings(library, embeddingModel, queryVectors[0].length);
    dense = await vectorBackend(settings.vectorBackend).search({
      queryVectors,
      embeddingModel,
      library,
      limit: settings.maxCandidates,
    });
  }

  const chunksById = new Map();
  for (const { material, content } of library) {
    for (const chunk of content.chunks) chunksById.set(chunk.id, { chunk, material });
  }
  dense = dense.filter((hit) => chunksById.has(hit.chunkId));
  const similarities = new Map(dense.map((hit) => [hit.chunkId, hit.similarity]));

  // Words are matched with the question itself, not with its sub-questions
  const lexical = chosen.usesWords ? matchWords(queries[0], library, settings.bm25) : null;
  const overlap = (chunkId) =>
    lexical ? lexical.overlap(chunkId, chunksById.get(chunkId).material) : null;

  const results = chosen.rank({ dense, lexical, settings, overlap }).map(({ chunkId, score }) => {
    const { chunk, material } = chunksById.get(chunkId);
    return {
      chunkId,
      materialId: material._id.toString(),
      title: material.title,
      courseTitle: material.courseTitle,
      courseNo: material.courseNo,
      type: material.type,
      fileUrl: material.fileUrl,
      originalFileName: material.originalFileName,
      text: chunk.text,
      position: chunk.position,
      page: chunk.page,
      pageEnd: chunk.pageEnd,
      pageType: chunk.pageType,
      score,
      similarity: similarities.get(chunkId) ?? null,
      overlap: overlap(chunkId),
    };
  });
  return { results, outdatedChunks };
};

/**
 * False if even the best match is weak: then the question isn't about these materials.
 * Similarities are missing when the strategy only matches words (bm25).
 */
export const hasConfidentMatch = (results, minTopScore) => {
  const similarities = results.map((chunk) => chunk.similarity).filter((value) => value !== null);
  if (similarities.length === 0) return results.length > 0;
  return similarities.reduce((best, value) => Math.max(best, value), -1) >= minTopScore;
};

/** Load the chunks a user may read before the first question. */
export const preloadChunks = async (materialScope) => {
  await loadPermittedChunks(materialScope);
};
