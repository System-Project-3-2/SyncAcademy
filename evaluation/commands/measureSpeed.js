// SPDX-License-Identifier: MIT
/**
 * Measure how long search, the tutor and quiz generation take. Needs Ollama. Close other
 * programs first. The tutor runs as the application does by default, without the web.
 */
import { aiSettings } from "../../backend/config/aiConfig.js";
import { embedQuery } from "../../backend/services/embeddingServices.js";
import { generateQuestionsFromChunk } from "../../backend/services/quizGeneratorService.js";
import { answerQuestion } from "../../backend/services/ragService.js";
import { retrieve } from "../../backend/services/retrieval/index.js";
import { loadPassages } from "../lib/corpus.js";
import { readEnvironment } from "../lib/environment.js";
import { loadQuestions, writeFile } from "../lib/files.js";
import { quizPassages, tutorQuestions } from "../lib/samples.js";
import { STRATEGY_NAMES } from "../lib/search.js";
import { loadVectors, useModel } from "../lib/vectors.js";

const REQUESTS = 12;
const print = console.log;
console.log = () => {}; // the tutor logs every step

useModel("bge");
const passages = await loadPassages();
const questions = loadQuestions();
const { library } = loadVectors("bge", passages, questions);
const loadLibrary = async () => library;
const environment = { ...(await readEnvironment()), passages: passages.length };

const timed = async (work) => {
  const start = performance.now();
  const result = await work();
  return [performance.now() - start, result];
};

await embedQuery("warm up"); // loading the model is not part of a request
const search = [];
for (const { text } of questions) {
  const [embed, vector] = await timed(() => embedQuery(text));
  const times = { embed };
  for (const strategy of STRATEGY_NAMES)
    [times[strategy]] = await timed(() =>
      retrieve({
        queries: [text],
        strategy,
        settings: aiSettings().retrieval,
        embed: async () => vector,
        loadLibrary,
      }),
    );
  search.push(times);
}
print("search done");

const ask = (question) =>
  answerQuestion({
    question,
    materialScope: {},
    sources: { loadLibrary, searchWeb: async () => [] },
  });
const sample = tutorQuestions(questions).filter(({ kind }) => kind === "answerable");
await ask(sample[REQUESTS].text); // warm up
const tutor = [];
for (const { text } of sample.slice(0, REQUESTS)) {
  const { metadata } = await ask(text);
  tutor.push(metadata.latencyMs);
  print(`tutor ${tutor.length}/${REQUESTS}`);
}

const quiz = [];
for (const { text } of quizPassages(passages).slice(0, REQUESTS)) {
  const [time] = await timed(() => generateQuestionsFromChunk(text, 1, "medium"));
  quiz.push(time);
  print(`quiz ${quiz.length}/${REQUESTS}`);
}
writeFile(
  "outputs/speed.json",
  `${JSON.stringify({ environment, search, tutor, quiz }, null, 1)}\n`,
);
