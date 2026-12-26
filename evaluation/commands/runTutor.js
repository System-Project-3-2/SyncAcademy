// SPDX-License-Identifier: MIT
/**
 * Let the tutor answer the sampled questions in every condition. Needs Ollama with
 * OLLAMA_MODEL. Web search is off, because its results change. Takes hours without a
 * graphics card. Stop it at any time: finished answers are kept and skipped next time.
 */
import { aiSettings } from "../../backend/config/aiConfig.js";
import { answerQuestion } from "../../backend/services/ragService.js";
import { CONDITIONS } from "../lib/conditions.js";
import { loadPassages } from "../lib/corpus.js";
import { saveEnvironment } from "../lib/environment.js";
import { appendJsonLine, loadQuestions, readJsonLines } from "../lib/files.js";
import { tutorQuestions } from "../lib/samples.js";
import { loadVectors, useModel } from "../lib/vectors.js";

const FILE = "outputs/tutor.jsonl";
const print = console.log;
console.log = () => {}; // the tutor logs every step

useModel("bge");
const questions = loadQuestions();
const { library, embed } = loadVectors("bge", await loadPassages(), questions);
const done = new Set(readJsonLines(FILE).map((line) => line.id));
if (done.size === 0) await saveEnvironment("outputs/tutor-environment.json");

for (const question of tutorQuestions(questions)) {
  for (const [condition, { tutor, withoutMaterials }] of Object.entries(CONDITIONS)) {
    const id = `${question.id}|${condition}`;
    if (done.has(id)) continue;
    const settings = aiSettings();
    Object.assign(settings.tutor, tutor);
    const { answer, sources, metadata } = await answerQuestion({
      question: question.text,
      materialScope: {},
      settings,
      sources: {
        embed,
        loadLibrary: async () => (withoutMaterials ? [] : library),
        searchWeb: async () => [],
      },
    });
    appendJsonLine(FILE, { id, question: question.id, condition, answer, sources, metadata });
    print(`${id}: ${metadata.route}, ${(metadata.latencyMs.total / 1000).toFixed(0)} s`);
  }
}
