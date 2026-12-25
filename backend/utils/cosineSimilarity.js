// SPDX-License-Identifier: MIT
export const cosineSimilarity = (vecA, vecB) => {
  if (!vecA || !vecB) {
    throw new Error("Input vectors must not be null or undefined");
  }

  if (vecA.length !== vecB.length) {
    throw new Error("Vectors must be of the same length");
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += Math.pow(vecA[i], 2);
    normB += Math.pow(vecB[i], 2);
  }

  normA = Math.sqrt(normA);
  normB = Math.sqrt(normB);

  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dotProduct / (normA * normB);
};
