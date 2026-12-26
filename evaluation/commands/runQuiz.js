// SPDX-License-Identifier: MIT
/**
 * Generate one quiz question from each sampled passage. Needs Ollama. Questions that
 * the application's word-overlap filter would drop are kept and marked. Can be stopped
 * and continued.
 */
import {
  generateQuestionsFromChunk,
  isQuestionGrounded,
} from "../../backend/services/quizGeneratorService.js";
import { isAiOffline, UserFacingError } from "../../backend/utils/aiErrors.js";
import { loadPassages } from "../lib/corpus.js";
import { saveEnvironment } from "../lib/environment.js";
import { appendJsonLine, readJsonLines } from "../lib/files.js";
import { quizPassages } from "../lib/samples.js";

const FILE = "outputs/quiz.jsonl";
const done = new Set(readJsonLines(FILE).map((line) => line.id));
if (done.size === 0) await saveEnvironment("outputs/quiz-environment.json");

for (const { id, text } of quizPassages(await loadPassages())) {
  if (done.has(id)) continue;
  const start = Date.now();
  let question = null;
  let failure = null;
  try {
    [question = null] = await generateQuestionsFromChunk(text, 1, "medium");
  } catch (error) {
    // A reply that can't be used is a result. A missing model is not.
    if (isAiOffline(error) || error instanceof UserFacingError) throw error;
    failure = error.message;
  }
  if (!question) failure ??= "no usable question in the reply";
  const passedFilter = question ? isQuestionGrounded(question.questionText, text) : null;
  appendJsonLine(FILE, { id, question, failure, passedFilter, latencyMs: Date.now() - start });
  console.log(`${id}: ${question ? (passedFilter ? "ok" : "filtered out") : "no question"}`);
}
