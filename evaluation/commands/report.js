// SPDX-License-Identifier: MIT
/**
 * Write every table that the stored labels and outputs allow to results/, as CSV and
 * LaTeX. Needs neither Ollama nor a database. A table whose labels are missing is not
 * written, and an older copy of it is removed.
 */
import fs from "node:fs";
import { loadPassages } from "../lib/corpus.js";
import { inEvaluation, loadQuestions, readJson, readJsonLines } from "../lib/files.js";
import { blindId, combineLabels, readLabels } from "../lib/labels.js";
import {
  agreementRows,
  corpusTable,
  questionTable,
  quizFilterTable,
  quizTable,
  searchTables,
  speedTable,
  tutorTable,
} from "../lib/report.js";
import { quizPassages, tutorQuestions } from "../lib/samples.js";
import { createSearch, MODEL_KEYS } from "../lib/search.js";
import { CONDITIONS } from "../lib/conditions.js";
import { saveTable } from "../lib/tables.js";
import { searchId, searchPool } from "../lib/tasks.js";

const passages = await loadPassages();
const questions = loadQuestions();
const tutor = readJsonLines("outputs/tutor.jsonl");
const quiz = readJsonLines("outputs/quiz.jsonl");
const tables = [corpusTable(readJson("corpus", "corpus.json"), passages), questionTable(questions)];
const agreement = [];
const waiting = [];

if (fs.existsSync(inEvaluation("outputs", "speed.json")))
  tables.push(speedTable(readJson("outputs", "speed.json")));
else waiting.push("speed: run npm run speed");

/** Add the tables of one part when its outputs are complete and its labels are agreed. */
const addPart = async (kind, ids, isComplete, makeTables) => {
  if (!isComplete) return waiting.push(`${kind}: outputs are not complete`);
  const labels = combineLabels(kind, ids, readLabels(kind));
  if (!labels.ready) return waiting.push(`${kind}: ${labels.problem}`);
  agreement.push(...agreementRows(kind, labels));
  if (labels.corrected > 0)
    console.log(`${kind}: ${labels.corrected} equal labels were corrected jointly`);
  return tables.push(...(await makeTables(labels.agreed)));
};

const pool = await searchPool(passages, questions);
const searchIds = [...pool].flatMap(([q, found]) => found.map((passage) => searchId(q, passage)));
await addPart("search", searchIds, true, (agreed) =>
  searchTables({
    questions,
    pool,
    agreed,
    searches: Object.fromEntries(
      MODEL_KEYS.map((key) => [key, createSearch(key, passages, questions)]),
    ),
  }),
);

const answers = tutorQuestions(questions).length * Object.keys(CONDITIONS).length;
await addPart(
  "tutor",
  tutor.map(({ id }) => blindId(id)),
  tutor.length === answers,
  (agreed) => [tutorTable({ questions, outputs: tutor, agreed })],
);

const isQuizComplete = quiz.length === quizPassages(passages).length;
if (isQuizComplete) tables.push(quizFilterTable(quiz));
await addPart(
  "quiz",
  quiz.filter(({ question }) => question).map(({ id }) => blindId(id)),
  isQuizComplete,
  (agreed) => [quizTable({ outputs: quiz, agreed })],
);

if (agreement.length > 0)
  tables.push({
    name: "agreement",
    caption: "Agreement between the two annotators before differences were resolved",
    rows: agreement,
  });

const results = inEvaluation("results");
if (fs.existsSync(results))
  fs.readdirSync(results)
    .filter((file) => /\.(csv|tex)$/.test(file))
    .forEach((file) => fs.rmSync(inEvaluation("results", file)));
tables.forEach((table) => saveTable(table));

console.log(`Written to evaluation/results: ${tables.map(({ name }) => name).join(", ")}`);
if (waiting.length > 0) console.log(`Not written yet:\n  ${waiting.join("\n  ")}`);
