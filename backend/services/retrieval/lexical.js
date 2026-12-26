// SPDX-License-Identifier: MIT
/** Word matching between a question and the permitted chunks. */
import { tokenize } from "./text.js";

/**
 * @param {string} query
 * @param {Array<{material: object, content: object}>} library
 * @param {{k1: number, b: number}} bm25
 * @returns {{
 *   wordCount: number,
 *   overlap: (chunkId: string, material: object) => number,
 *   bm25: Map<string, number>
 * }}
 *   overlap: share of the question's words found in the chunk or its material's titles.
 *   bm25: score of each chunk that contains a word of the question. Word statistics
 *   come from the permitted chunks only, so scores reveal nothing about other courses.
 */
export const matchWords = (query, library, { k1, b }) => {
  const tokens = tokenize(query);
  const words = [...new Set(tokens)];

  let chunkCount = 0;
  let totalLength = 0;
  const documentFrequency = new Map(words.map((word) => [word, 0]));
  for (const { content } of library) {
    chunkCount += content.chunks.length;
    for (const length of content.words.lengths) totalLength += length;
    for (const word of words) {
      const found = content.words.postings.get(word)?.length / 2 || 0;
      documentFrequency.set(word, documentFrequency.get(word) + found);
    }
  }
  const averageLength = totalLength / chunkCount || 1;

  const bm25 = new Map();
  const wordsInText = new Map(); // chunkId → words of the question found in it
  for (const { content } of library) {
    const { lengths, postings } = content.words;
    for (const word of words) {
      const posting = postings.get(word) || [];
      const n = documentFrequency.get(word);
      const idf = Math.log(1 + (chunkCount - n + 0.5) / (n + 0.5));
      for (let i = 0; i < posting.length; i += 2) {
        const { id } = content.chunks[posting[i]];
        const count = posting[i + 1];
        const norm = k1 * (1 - b + (b * lengths[posting[i]]) / averageLength);
        bm25.set(id, (bm25.get(id) || 0) + (idf * count * (k1 + 1)) / (count + norm));
        if (!wordsInText.has(id)) wordsInText.set(id, []);
        wordsInText.get(id).push(word);
      }
    }
  }

  const titleWords = new Map(); // material → words of the question in its titles
  const inTitle = (material) => {
    if (!titleWords.has(material)) {
      const title = new Set(tokenize(`${material.title || ""} ${material.courseTitle || ""}`));
      titleWords.set(
        material,
        words.filter((word) => title.has(word)),
      );
    }
    return titleWords.get(material);
  };

  return {
    wordCount: tokens.length,
    bm25,
    overlap: (chunkId, material) =>
      words.length === 0
        ? 0
        : new Set([...inTitle(material), ...(wordsInText.get(chunkId) || [])]).size / words.length,
  };
};
