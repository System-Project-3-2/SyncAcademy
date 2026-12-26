// SPDX-License-Identifier: MIT
/**
 * Where the most similar chunks are found.
 *
 * A backend is an object with one method:
 *
 *   search({ queryVectors, embeddingModel, library, limit })
 *     queryVectors    unit vectors of the question and its sub-questions
 *     embeddingModel  the model that made them; only its chunks may be returned
 *     library         the permitted materials, from loadPermittedChunks()
 *     limit           the most hits to return
 *   → Promise<Array<{ chunkId: string, similarity: number }>>, best first
 *
 * To add a vector database, write such an object, register it here and name it in
 * config/aiConfig.js. It must search only the materials in `library`. Hits for
 * other chunks are ignored, so a mistake can't reveal another course.
 */

const dot = (a, b) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
};

/** Chunks from before models were recorded are used if their size fits. */
export const isComparable = (chunk, embeddingModel, dimension) =>
  chunk.vector.length === dimension &&
  (!chunk.embeddingModel || chunk.embeddingModel === embeddingModel);

/** Compares the question with every permitted chunk. Exact, and needs no other service. */
const inProcess = {
  search: async ({ queryVectors, embeddingModel, library, limit }) => {
    const hits = [];
    for (const { content } of library) {
      for (const chunk of content.chunks) {
        if (!isComparable(chunk, embeddingModel, queryVectors[0].length)) continue;
        let similarity = -1;
        for (const vector of queryVectors)
          similarity = Math.max(similarity, dot(vector, chunk.vector));
        hits.push({ chunkId: chunk.id, similarity });
      }
    }
    return hits.sort((a, b) => b.similarity - a.similarity).slice(0, limit);
  },
};

const backends = new Map([["in-process", inProcess]]);

export const registerVectorBackend = (name, backend) => backends.set(name, backend);

export const vectorBackend = (name) => {
  if (!backends.has(name)) throw new Error(`Unknown vector backend "${name}"`);
  return backends.get(name);
};
