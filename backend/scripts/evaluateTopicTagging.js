// SPDX-License-Identifier: MIT
/**
 * Compare topic suggestions by name with suggestions by meaning, on a labelled sample.
 * The sample is the questions and notes of the demo and of the synthetic courses, whose
 * topic is known because each was written for one. It uses no database.
 *
 *   npm run topic-tags:evaluate                needs a working EMBEDDING_PROVIDER
 *   npm run topic-tags:evaluate -- --names-only
 */
import "dotenv/config";
import fs from "node:fs";
import { COMPLETED_QUIZ, DEMO_TOPICS, OPEN_QUIZ } from "../demo/demoCourse.js";
import { embeddingConfig } from "../services/embeddingServices.js";
import { compareMeanings, matchTopics, toTopic } from "../services/topicTaggingService.js";
import { TOPICS } from "../synthetic/topics.js";

const LEADS = [0, 0.01, 0.02, 0.03, 0.05];
const namesOnly = process.argv.includes("--names-only");

const synthetic = TOPICS.map(({ topicId, name }) => toTopic({ topicId, topicName: name }));
const demo = DEMO_TOPICS.map(toTopic);
const samples = {
  "Synthetic questions": [
    synthetic,
    TOPICS.flatMap(({ topicId, facts }) =>
      facts.map((fact) => ({ text: `${fact.question}\n${fact.sentence}`, topicId })),
    ),
  ],
  "Synthetic notes": [
    synthetic,
    TOPICS.map(({ topicId, intro, facts }) => ({
      text: [intro, ...facts.map((fact) => fact.sentence)].join(" "),
      topicId,
    })),
  ],
  "Demo questions": [
    demo,
    [...COMPLETED_QUIZ.questions, ...OPEN_QUIZ.questions].map((question) => ({
      text: `${question.questionText}\n${question.explanation}`,
      topicId: question.topicId,
    })),
  ],
  "Demo notes": [
    demo,
    DEMO_TOPICS.map(({ topicId, file }) => ({
      text: fs.readFileSync(new URL(`../demo/corpus/${file}`, import.meta.url), "utf8"),
      topicId,
    })),
  ],
};

const count = (label, answers) => {
  const right = answers.filter(({ topicId, answer }) => answer === topicId).length;
  const none = answers.filter(({ answer }) => !answer).length;
  console.log(
    `  ${label.padEnd(34)} right ${right}, wrong ${answers.length - right - none}, none ${none}`,
  );
};

try {
  if (!namesOnly) console.log(`Embedding model: ${embeddingConfig().model}`);
  for (const [name, [topics, items]] of Object.entries(samples)) {
    const results = [];
    for (const { text, topicId } of items) {
      const named = matchTopics(text, topics)[0]?.topicId;
      const [first, second] = namesOnly ? [] : await compareMeanings(text, topics);
      results.push({
        topicId,
        named,
        nearest: first?.topicId,
        lead: first ? first.similarity - second.similarity : 0,
      });
    }

    console.log(`\n${name} (${items.length})`);
    count(
      "by name",
      results.map((r) => ({ ...r, answer: r.named })),
    );
    if (namesOnly) continue;
    count(
      "by meaning only",
      results.map((r) => ({ ...r, answer: r.nearest })),
    );
    for (const lead of LEADS) {
      count(
        `by name, else meaning, lead ${lead}`,
        results.map((r) => ({ ...r, answer: r.named || (r.lead >= lead ? r.nearest : null) })),
      );
    }
  }
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
}
