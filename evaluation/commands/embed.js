// SPDX-License-Identifier: MIT
/** Embed the passages and questions with both models. Needs Ollama. Run after changing either. */
import {
  embeddingConfig,
  embedQuery,
  embedText,
} from "../../backend/services/embeddingServices.js";
import { loadPassages } from "../lib/corpus.js";
import { loadQuestions, sha256, writeFile } from "../lib/files.js";
import { MODELS, questionTexts, textHash, useModel } from "../lib/vectors.js";

const passages = await loadPassages();
const questions = questionTexts(loadQuestions());

for (const [key, { name }] of Object.entries(MODELS)) {
  useModel(key);
  const vectors = [];
  for (const { text } of passages) vectors.push(await embedText(text));
  for (const text of questions) vectors.push(await embedQuery(text));

  const dimension = vectors[0].length;
  const bytes = Buffer.alloc(vectors.length * dimension * 4);
  vectors.flat().forEach((value, i) => bytes.writeFloatLE(value, i * 4));
  writeFile(`vectors/${key}.bin`, bytes);
  const info = {
    model: name,
    ollamaModel: MODELS[key].ollama,
    vectorModel: embeddingConfig().vectorModel,
    dimension,
    passages: passages.length,
    questions: questions.length,
    textHash: textHash(passages, questions),
    sha256: sha256(bytes),
  };
  writeFile(`vectors/${key}.json`, `${JSON.stringify(info, null, 2)}\n`);
  console.log(`${name}: ${vectors.length} vectors of ${dimension} numbers`);
}
