// SPDX-License-Identifier: MIT
/**
 * Stored embeddings, so that the search evaluation needs neither Ollama nor a database.
 * vectors/<model>.bin holds 32-bit numbers (little endian), first the passages and then
 * the questions, in the order listed in vectors/<model>.json.
 */
import fs from "node:fs";
import { createLibrary } from "../../backend/services/retrieval/index.js";
import { analyzeQuery } from "../../backend/services/queryAnalyzer.js";
import { inEvaluation, readJson, sha256 } from "./files.js";

export const MODELS = {
  bge: { name: "bge-small-en-v1.5", ollama: "hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16" },
  minilm: { name: "all-MiniLM-L6-v2", ollama: "all-minilm" },
};

/** Make the backend's embedding code use one of the models above. */
export const useModel = (key) => {
  process.env.EMBEDDING_PROVIDER = "ollama";
  process.env.OLLAMA_EMBEDDING_MODEL = MODELS[key].ollama;
};

/** Each question, and the sub-questions that the tutor makes from it. */
export const questionTexts = (questions) => [
  ...new Set(questions.flatMap(({ text }) => [text, ...analyzeQuery(text).expandedQueries])),
];

export const textHash = (passages, texts) =>
  sha256(JSON.stringify([passages.map((p) => [p.id, p.text]), texts]));

/** @returns {{library: Array<object>, embed: (text: string) => Promise<Float32Array>}} */
export const loadVectors = (key, passages, questions) => {
  const texts = questionTexts(questions);
  const info = readJson("vectors", `${key}.json`);
  const bytes = fs.readFileSync(inEvaluation("vectors", `${key}.bin`));
  if (info.textHash !== textHash(passages, texts) || info.sha256 !== sha256(bytes))
    throw new Error(`vectors/${key} was made from other text. Run "npm run embed" with Ollama.`);

  const vector = (index) =>
    Float32Array.from({ length: info.dimension }, (_, i) =>
      bytes.readFloatLE((index * info.dimension + i) * 4),
    );
  const byMaterial = new Map();
  passages.forEach((passage, index) => {
    if (!byMaterial.has(passage.material))
      byMaterial.set(passage.material, { material: passage.material, chunks: [] });
    byMaterial.get(passage.material).chunks.push({
      id: passage.id,
      chunkText: passage.text,
      embedding: vector(index),
      embeddingModel: info.vectorModel,
      position: passage.position,
      page: passage.page,
      pageEnd: passage.pageEnd,
      pageType: "page",
    });
  });
  const questionVectors = new Map(texts.map((text, i) => [text, vector(passages.length + i)]));
  return {
    library: createLibrary([...byMaterial.values()]),
    embed: async (text) => {
      if (!questionVectors.has(text)) throw new Error(`No stored vector for: ${text}`);
      return questionVectors.get(text);
    },
  };
};
