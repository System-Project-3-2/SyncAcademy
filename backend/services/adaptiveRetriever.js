/**
 * Finds the material chunks most similar to a question.
 *
 * Chunks are kept in memory because reading them from the database takes
 * seconds. Uploading, editing or deleting a material clears that copy.
 */
import MaterialChunk from "../models/materialChunkModel.js";
import "../models/materialModel.js"; // needed by populate()
import { embedQuery } from "./embeddingServices.js";
import { cosineSimilarity } from "../utils/cosineSimilarity.js";
import { ROUTING } from "./answerRouter.js";

const MAX_CHUNKS = Number(process.env.RAG_MAX_CHUNKS) || 3;
const MAX_SCORE_GAP = 0.08; // drop chunks far behind the best one
const MIN_WORDS = 8; // skips slide footers such as "Thank You"
const CACHE_MS = 5 * 60 * 1000;

// ── Chunk cache ───────────────────────────────────────────────────────────────

let cache = null; // { at, chunks: Promise<Array> }

export const clearChunkCache = () => {
  cache = null;
};

const readChunks = async () => {
  const chunks = await MaterialChunk.find()
    .populate({ path: "materialId", select: "title courseTitle courseNo type fileUrl" })
    .select("materialId chunkText embedding")
    .lean();

  return chunks
    .filter((c) => c.materialId && (c.chunkText.match(/\p{L}{2,}/gu) || []).length >= MIN_WORDS)
    .map((c) => ({
      materialId: c.materialId._id.toString(),
      title: c.materialId.title,
      courseTitle: c.materialId.courseTitle,
      courseNo: c.materialId.courseNo,
      type: c.materialId.type,
      fileUrl: c.materialId.fileUrl,
      text: c.chunkText,
      embedding: c.embedding,
    }));
};

const loadChunks = async ({ courseNo, type } = {}) => {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const entry = { at: Date.now(), chunks: readChunks() };
    cache = entry;
    // Do not keep a failed read.
    entry.chunks.catch(() => {
      if (cache === entry) cache = null;
    });
  }
  const chunks = await cache.chunks;
  return chunks.filter((c) => (!courseNo || c.courseNo === courseNo) && (!type || c.type === type));
};

// ── Search ────────────────────────────────────────────────────────────────────

/**
 * @param {string[]} queries - the question plus any sub-questions
 * @param {{courseNo?: string, type?: string}} [filters]
 * @returns {Promise<{chunks: Array, bestScore: number}>} chunks relevant enough to use, best first
 */
export const retrieveChunks = async (queries, filters) => {
  const [candidates, embeddings] = await Promise.all([
    loadChunks(filters),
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
export const listMaterials = async (filters) => {
  const materials = new Map((await loadChunks(filters)).map((c) => [c.materialId, c]));
  return [...materials.values()].map(({ courseNo, courseTitle, title, type }) => ({
    courseNo,
    courseTitle,
    title,
    type,
  }));
};
