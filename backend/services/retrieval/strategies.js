// SPDX-License-Identifier: MIT
/**
 * The ways to rank chunks for a question. Each one gets
 *   dense    [{ chunkId, similarity }], best first (empty if usesVectors is false)
 *   lexical  word matches, see lexical.js (null if usesWords is false)
 *   settings the `retrieval` part of config/aiConfig.js
 *   overlap  share of the question's words found in a chunk
 * and returns [{ chunkId, score }], best first.
 */

/** A short question must share more of its words, because one stray word is easily matched. */
const enoughOverlap = ({ lexical, settings: { gate }, overlap }) => {
  const minimum =
    lexical.wordCount <= gate.shortQueryWords ? gate.shortQueryMinOverlap : gate.minOverlap;
  return (chunkId) => overlap(chunkId) >= minimum;
};

const byScore = (a, b) => b.score - a.score;

const similarEnough = ({ dense, settings }) =>
  dense
    .filter((hit) => hit.similarity >= settings.minSimilarity)
    .map(({ chunkId, similarity }) => ({ chunkId, score: similarity }));

const rankByWords = (context) => {
  const accept = enoughOverlap(context);
  return [...context.lexical.bm25]
    .filter(([chunkId]) => accept(chunkId))
    .map(([chunkId, score]) => ({ chunkId, score }))
    .sort(byScore);
};

export const STRATEGIES = {
  /** Word matching only. Works without an embedding model. */
  bm25: { usesVectors: false, usesWords: true, rank: rankByWords },

  /** Cosine similarity of embeddings. */
  dense: { usesVectors: true, usesWords: false, rank: similarEnough },

  /** Dense order, without chunks that share too few words with the question. */
  gated: {
    usesVectors: true,
    usesWords: true,
    rank: (context) => {
      const { gate } = context.settings;
      const accept = enoughOverlap(context);
      const isShort = context.lexical.wordCount <= gate.shortQueryWords;
      return similarEnough(context).filter(({ chunkId, score }) => {
        if (!accept(chunkId)) return false;
        const hybrid =
          score * gate.similarityWeight + context.overlap(chunkId) * (1 - gate.similarityWeight);
        return isShort || hybrid >= gate.minHybridScore;
      });
    },
  },

  /** Reciprocal rank fusion: chunks near the top of the dense or the BM25 list win. */
  fusion: {
    usesVectors: true,
    usesWords: true,
    rank: (context) => {
      const { k, depth } = context.settings.fusion;
      const scores = new Map();
      for (const list of [similarEnough(context), rankByWords(context)]) {
        list.slice(0, depth).forEach(({ chunkId }, index) => {
          scores.set(chunkId, (scores.get(chunkId) || 0) + 1 / (k + index + 1));
        });
      }
      return [...scores].map(([chunkId, score]) => ({ chunkId, score })).sort(byScore);
    },
  },
};

export const STRATEGY_NAMES = Object.keys(STRATEGIES);
