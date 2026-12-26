// SPDX-License-Identifier: MIT
/**
 * What the annotators have to label. Each kind is a list of groups: a heading, text that
 * applies to the whole group, and the items to label.
 */
import { aiSettings } from "../../backend/config/aiConfig.js";
import { analyzeQuery } from "../../backend/services/queryAnalyzer.js";
import { findChunks } from "../../backend/services/ragService.js";
import { quizPassages, tutorQuestions } from "./samples.js";
import { ALWAYS_SHOW, createSearch, MODEL_KEYS, STRATEGY_NAMES, tuningGrid } from "./search.js";
import { blindId } from "./labels.js";
import { loadVectors, useModel } from "./vectors.js";

const OFF_TOPIC_DEPTH = 3;

const describe = ({ text, page, pageEnd, material }) => ({
  text,
  place: `${material.title}, PDF page ${pageEnd > page ? `${page}-${pageEnd}` : page}`,
});

/**
 * The passages to judge for each question: the first ten of every strategy, with both
 * embedding models and every setting that tuning may choose. For off-topic questions only the three closest, to check that the
 * book really does not answer them.
 */
export const searchPool = async (passages, questions) => {
  const searches = MODEL_KEYS.map((key) => createSearch(key, passages, questions));
  const pool = new Map();
  for (const { id, text, kind } of questions) {
    const found = new Set();
    if (kind === "off-topic") {
      const closest = await searches[0](text, "dense", { ...ALWAYS_SHOW, minSimilarity: 0 });
      closest.slice(0, OFF_TOPIC_DEPTH).forEach((passage) => found.add(passage));
    } else {
      for (const search of searches)
        for (const strategy of STRATEGY_NAMES)
          for (const choice of tuningGrid(strategy, ["minTopScore"]))
            (await search(text, strategy, { ...choice, ...ALWAYS_SHOW })).forEach((passage) =>
              found.add(passage),
            );
    }
    pool.set(id, [...found].sort());
  }
  return pool;
};

export const searchId = (question, passage) => `${question}|${passage}`;

export const searchTasks = async (passages, questions) => {
  const byId = new Map(passages.map((passage) => [passage.id, passage]));
  const pool = await searchPool(passages, questions);
  return questions.map(({ id, text }) => ({
    id,
    heading: text,
    context: [],
    items: pool.get(id).map((passage) => ({
      id: searchId(id, passage),
      ...describe(byId.get(passage)),
    })),
  }));
};

/** Every passage any set-up could give the model, the same for each answer to a question. */
const tutorPassages = async (passages, questions) => {
  useModel("bge");
  const { library, embed } = loadVectors("bge", passages, questions);
  const settings = aiSettings();
  settings.tutor.relevanceGate = false;
  const byId = new Map(passages.map((passage) => [passage.id, passage]));
  return async (question) => {
    const { chunks } = await findChunks(analyzeQuery(question).expandedQueries, {}, settings, {
      embed,
      loadLibrary: async () => library,
    });
    return chunks.map((chunk) => describe(byId.get(chunk.chunkId)));
  };
};

export const tutorTasks = async (passages, questions, outputs) => {
  const passagesFor = await tutorPassages(passages, questions);
  const groups = [];
  for (const { id, text } of tutorQuestions(questions)) {
    const items = outputs
      .filter((output) => output.question === id)
      .map((output) => ({ id: blindId(output.id), text: output.answer }));
    if (items.length > 0)
      groups.push({ id, heading: text, context: await passagesFor(text), items });
  }
  return groups;
};

export const quizTasks = (passages, outputs) => {
  const byId = new Map(passages.map((passage) => [passage.id, passage]));
  const expected = new Set(quizPassages(passages).map(({ id }) => id));
  return outputs
    .filter(({ id, question }) => expected.has(id) && question)
    .map(({ id, question }) => ({
      id,
      heading: question.questionText,
      context: [describe(byId.get(id))],
      items: [
        {
          id: blindId(id),
          text: question.options
            .map((option, i) => `${i === question.correctAnswer ? "✔" : "○"} ${option}`)
            .join("\n"),
        },
      ],
    }));
};
