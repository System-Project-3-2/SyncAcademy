// SPDX-License-Identifier: MIT
/**
 * Finds the material chunks most similar to a question.
 *
 * Only materials that the user may open are searched. Chunks are kept in memory
 * because reading them from the database takes seconds, but the list of permitted
 * materials is read again for every question, so a change of access applies at once.
 */
import Material from "../models/materialModel.js";
import MaterialChunk from "../models/materialChunkModel.js";
import { embedQuery } from "./embeddingServices.js";
import { cosineSimilarity } from "../utils/cosineSimilarity.js";
import { ROUTING } from "./answerRouter.js";

const MAX_CHUNKS = Number(process.env.RAG_MAX_CHUNKS) || 3;
const MAX_SCORE_GAP = 0.08; // drop chunks far behind the best one
const MIN_WORDS = 8; // skips slide footers such as "Thank You"

// ── Chunk cache ───────────────────────────────────────────────────────────────

let cache = null; // { version, chunks: Promise<Map<materialId, Array<{text, embedding}>>> }

export const clearChunkCache = () => {
  cache = null;
};

/** Changes when chunks are added or removed, also by a script or another server. */
const readVersion = async () => {
  const [count, newest] = await Promise.all([
    MaterialChunk.estimatedDocumentCount(),
    MaterialChunk.findOne().sort({ _id: -1 }).select("_id").lean(),
  ]);
  return `${count}:${newest?._id}`;
};

const readChunks = async () => {
  const chunks = await MaterialChunk.find().select("materialId chunkText embedding").lean();

  const byMaterial = new Map();
  for (const { materialId, chunkText, embedding } of chunks) {
    if ((chunkText.match(/\p{L}{2,}/gu) || []).length < MIN_WORDS) continue;
    const key = materialId.toString();
    if (!byMaterial.has(key)) byMaterial.set(key, []);
    byMaterial.get(key).push({ text: chunkText, embedding });
  }
  return byMaterial;
};

const loadChunksByMaterial = async () => {
  const version = await readVersion();
  if (cache?.version !== version) {
    const entry = { version, chunks: readChunks() };
    cache = entry;
    // Do not keep a failed read.
    entry.chunks.catch(() => {
      if (cache === entry) cache = null;
    });
  }
  return cache.chunks;
};

/** Read the chunks before the first question. Returns nothing, as no user is involved. */
export const preloadChunks = async () => {
  await loadChunksByMaterial();
};

// ── Access ────────────────────────────────────────────────────────────────────

/** Materials inside a scope from buildMaterialScope(). */
const findMaterials = (materialScope) => {
  // Required, so a caller can't search every course by leaving it out
  if (!materialScope) throw new Error("materialScope is required");
  return Material.find(materialScope).select("title courseTitle courseNo type fileUrl").lean();
};

const loadChunks = async (materialScope) => {
  const [materials, byMaterial] = await Promise.all([findMaterials(materialScope), loadChunksByMaterial()]);
  return materials.flatMap(({ _id, title, courseTitle, courseNo, type, fileUrl }) =>
    (byMaterial.get(_id.toString()) || []).map((chunk) => ({
      materialId: _id.toString(), title, courseTitle, courseNo, type, fileUrl, ...chunk,
    }))
  );
};

// ── Search ────────────────────────────────────────────────────────────────────

/**
 * @param {string[]} queries - the question plus any sub-questions
 * @param {object} materialScope - Material query limiting what may be read
 * @returns {Promise<{chunks: Array, bestScore: number}>} chunks relevant enough to use, best first
 */
export const retrieveChunks = async (queries, materialScope) => {
  const [candidates, embeddings] = await Promise.all([
    loadChunks(materialScope),
    Promise.all(queries.map(embedQuery)),
  ]);

  const seen = new Set();
  const ranked = candidates
    .map(({ embedding, ...chunk }) => ({
      ...chunk,
      score: Math.max(...embeddings.map((query) => cosineSimilarity(query, embedding))),
    }))
    .sort((a, b) => b.score - a.score)
    .filter((chunk) => !seen.has(chunk.text) && seen.add(chunk.text));

  const bestScore = ranked[0]?.score ?? 0;
  const minScore = Math.max(ROUTING.partialScore, bestScore - MAX_SCORE_GAP);
  return { chunks: ranked.filter((c) => c.score >= minScore).slice(0, MAX_CHUNKS), bestScore };
};

/** One entry per material, for questions about what has been uploaded. */
export const listMaterials = (materialScope) => findMaterials(materialScope);
