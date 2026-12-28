// SPDX-License-Identifier: MIT
/** Turns stored outputs and agreed labels into tables: {name, caption, rows}. */
import { CONDITIONS, SELF_EVALUATED } from "./conditions.js";
import { METRICS, scoreSetup, splitQuestions, tune } from "./evaluateSearch.js";
import { blindId, fieldValues, FIELDS, pairedValues } from "./labels.js";
import { STRATEGY_NAMES } from "./search.js";
import {
  bootstrapInterval,
  cohensKappa,
  holm,
  mean,
  pairedTest,
  quantile,
  wilsonInterval,
} from "./statistics.js";
import { searchId } from "./tasks.js";
import { MODELS } from "./vectors.js";

const BASELINE = "gated"; // what the application uses for search
const fixed = (value, digits = 3) => value.toFixed(digits);
const withInterval = (value, [low, high]) => `${fixed(value)} [${fixed(low)}, ${fixed(high)}]`;

/** "75.0% [55.1, 88.0]", or "-" when there is nothing to count. */
export const percent = (count, total) => {
  if (total === 0) return "-";
  const [low, high] = wilsonInterval(count, total).map((share) => fixed(share * 100, 1));
  return `${fixed((count / total) * 100, 1)}% [${low}, ${high}]`;
};

// ── No labels needed ──────────────────────────────────────────────────────────

export const corpusTable = (corpus, passages) => ({
  name: "corpus",
  caption: `Passages from ${corpus.title} by ${corpus.author} (${corpus.licence})`,
  rows: corpus.chapters.map(({ id, title, firstPage, lastPage }, i) => ({
    Chapter: i + 1,
    Title: title,
    Pages: lastPage - firstPage + 1,
    Passages: passages.filter((passage) => passage.material._id === id).length,
  })),
});

export const questionTable = (questions) => ({
  name: "questions",
  caption: "Questions by kind, as drafted, and by split",
  rows: ["answerable", "off-topic"].map((kind) => {
    const count = (split) => questions.filter((q) => q.kind === kind && q.split === split).length;
    return { Kind: kind, Development: count("dev"), Test: count("test") };
  }),
});

const timing = (step, values) => ({
  Step: step,
  n: values.length,
  "Median (ms)": Number(fixed(quantile(values, 0.5), 1)),
  "95th percentile (ms)": Number(fixed(quantile(values, 0.95), 1)),
});

export const speedTable = ({ environment: e, search, tutor, quiz }) => ({
  name: "speed",
  caption:
    `Time per request on ${e.processor}, ${e.memoryGB} GB memory, ${e.system}, no graphics card used, ` +
    `Node ${e.node}, Ollama ${e.ollama}, ${e.chatModel} (${e.quantisation}), ${e.passages} passages`,
  rows: [
    timing(
      "Search: embed the question",
      search.map((s) => s.embed),
    ),
    ...STRATEGY_NAMES.map((name) =>
      timing(
        `Search: rank (${name})`,
        search.map((s) => s[name]),
      ),
    ),
    timing(
      "Tutor: first word",
      tutor.map((t) => t.firstToken),
    ),
    timing(
      "Tutor: whole answer",
      tutor.map((t) => t.total),
    ),
    timing("Quiz: one question", quiz),
  ],
});

export const quizFilterTable = (outputs) => {
  const made = outputs.filter(({ question }) => question);
  const kept = made.filter(({ passedFilter }) => passedFilter);
  return {
    name: "quiz-filter",
    caption:
      "Quiz questions that the 20% word-overlap filter keeps. This is a filter, not a measure of quality",
    rows: [
      { Step: "Passages used", Count: outputs.length },
      { Step: "Usable question returned", Count: made.length },
      { Step: "Kept by the filter", Count: kept.length },
    ],
  };
};

// ── Labels needed ─────────────────────────────────────────────────────────────

export const agreementRows = (kind, { pairs }) =>
  FIELDS[kind].map((field) => {
    const [a, b] = pairedValues(kind, field.name, pairs);
    const values = fieldValues(field);
    const kappa = (linear) => {
      const value = a.length > 0 ? cohensKappa(a, b, values, linear) : null;
      return value === null ? "-" : fixed(value);
    };
    return {
      Part: kind,
      Question: field.name,
      n: a.length,
      "Same answer": a.length
        ? `${fixed((a.filter((value, i) => value === b[i]).length / a.length) * 100, 1)}%`
        : "-",
      "Cohen's kappa": kappa(false),
      "Weighted kappa": values.length > 2 ? kappa(true) : "",
    };
  });

const describeChoice = (choice) =>
  Object.entries(choice)
    .map(([name, value]) => `${name}=${value}`)
    .join(", ");

/** Grades by question and passage. */
const gradesByQuestion = (pool, agreed) =>
  new Map(
    [...pool].map(([question, passages]) => [
      question,
      new Map(passages.map((p) => [p, Number(agreed.get(searchId(question, p)).grade)])),
    ]),
  );

/**
 * @param {object} params
 * @param {Array<object>} params.questions
 * @param {Map<string, string[]>} params.pool - the judged passages of each question
 * @param {Map<string, {grade: string}>} params.agreed - agreed labels by searchId
 * @param {Record<string, Function>} params.searches - by embedding model
 */
export const searchTables = async ({ questions, pool, agreed, searches }) => {
  const gradesOf = gradesByQuestion(pool, agreed);
  const groupsOf = (split) =>
    splitQuestions(
      questions.filter((q) => q.split === split),
      gradesOf,
    );
  const dev = groupsOf("dev");
  const test = groupsOf("test");

  const tuning = [];
  const results = [];
  const comparisons = [];
  for (const [modelKey, search] of Object.entries(searches)) {
    const model = MODELS[modelKey].name;
    const setups = { default: {}, tuned: {} };
    for (const strategy of STRATEGY_NAMES) {
      const { choice, objective } = await tune(search, strategy, dev, gradesOf);
      tuning.push({
        Model: model,
        Strategy: strategy,
        "Chosen settings": describeChoice(choice),
        "Development score": fixed(objective),
        "n (development)": dev.answerable.length + dev.offTopic.length,
      });
      setups.default[strategy] = await scoreSetup(search, strategy, {}, test, gradesOf);
      setups.tuned[strategy] = await scoreSetup(search, strategy, choice, test, gradesOf);
    }

    for (const [settings, scored] of Object.entries(setups)) {
      for (const [strategy, { scores, answeredOffTopic, unjudged }] of Object.entries(scored))
        results.push({
          Model: model,
          Settings: settings,
          Strategy: strategy,
          n: test.answerable.length,
          ...Object.fromEntries(
            Object.entries(scores).map(([metric, values]) => [
              metric,
              withInterval(mean(values), bootstrapInterval(values)),
            ]),
          ),
          "n (off-topic)": answeredOffTopic.length,
          "Off-topic questions with results": percent(
            answeredOffTopic.filter(Boolean).length,
            answeredOffTopic.length,
          ),
          "Passages without a label": unjudged,
        });

      for (const metric of Object.keys(METRICS)) {
        const others = STRATEGY_NAMES.filter((name) => name !== BASELINE);
        const base = scored[BASELINE].scores[metric];
        const pValues = others.map((name) => pairedTest(scored[name].scores[metric], base));
        const adjusted = holm(pValues);
        others.forEach((name, i) => {
          const differences = scored[name].scores[metric].map((value, q) => value - base[q]);
          comparisons.push({
            Model: model,
            Settings: settings,
            Metric: metric,
            Comparison: `${name} - ${BASELINE}`,
            n: differences.length,
            Difference: withInterval(mean(differences), bootstrapInterval(differences)),
            p: fixed(pValues[i], 4),
            "p (Holm)": fixed(adjusted[i], 4),
          });
        });
      }
    }
  }

  const left = [...dev.excluded, ...test.excluded].map(({ id }) => id);
  return [
    {
      name: "search",
      caption: `Search on the held-out test questions, mean and 95% bootstrap interval. ${
        left.length ? `Left out after labelling: ${left.join(", ")}` : "No question was left out"
      }`,
      rows: results,
    },
    {
      name: "search-comparisons",
      caption: `Difference from the ${BASELINE} strategy on the test questions, paired randomisation test`,
      rows: comparisons,
    },
    {
      name: "search-tuning",
      caption: "Settings chosen on the development questions",
      rows: tuning,
    },
  ];
};

/**
 * Do the search results hold when grades that an AI model doubted are changed as it suggests?
 * @param {object} params - as for searchTables, with `versions` instead of `agreed`
 * @param {Record<string, {agreed: Map<string, object>, corrected: number}>} params.versions
 */
export const aiCheckTable = async ({ questions, pool, versions, searches }) => {
  const rows = [];
  for (const [version, { agreed, corrected }] of Object.entries(versions)) {
    const gradesOf = gradesByQuestion(pool, agreed);
    const test = splitQuestions(
      questions.filter((q) => q.split === "test"),
      gradesOf,
    );
    for (const [modelKey, search] of Object.entries(searches)) {
      const scored = {};
      for (const strategy of STRATEGY_NAMES)
        scored[strategy] = (await scoreSetup(search, strategy, {}, test, gradesOf)).scores;
      const others = STRATEGY_NAMES.filter((name) => name !== BASELINE);
      const adjusted = holm(
        others.map((name) => pairedTest(scored[name]["nDCG@10"], scored[BASELINE]["nDCG@10"])),
      );
      for (const strategy of STRATEGY_NAMES)
        rows.push({
          Grades: version,
          "Grades changed": corrected,
          Model: MODELS[modelKey].name,
          Strategy: strategy,
          n: test.answerable.length,
          ...Object.fromEntries(
            Object.entries(scored[strategy]).map(([metric, values]) => [
              metric,
              withInterval(mean(values), bootstrapInterval(values)),
            ]),
          ),
          [`nDCG@10 against ${BASELINE}, p (Holm)`]:
            strategy === BASELINE ? "-" : fixed(adjusted[others.indexOf(strategy)], 4),
        });
    }
  }
  return {
    name: "search-ai-check",
    caption:
      "Search on the test questions, default settings, with the grades of the two annotators and with the changes that an AI model suggested. The AI's grades are a check, not labels",
    rows,
  };
};

/** One row for each tutor set-up. Refusals are what the annotators saw, not the route. */
export const tutorTable = ({ questions, outputs, agreed }) => {
  const kindOf = new Map(questions.map((q) => [q.id, q.kind]));
  const label = (output) => agreed.get(blindId(output.id));
  const row = (name, answers) => {
    const of = (kind) => answers.filter(({ question }) => kindOf.get(question) === kind);
    const isRefused = (answer) => answer.isBlocked || label(answer).answered === "0";
    const [answerable, offTopic] = [of("answerable"), of("off-topic")];
    const answered = answerable.filter((answer) => !isRefused(answer));
    const rated = (field) =>
      percent(answered.filter((answer) => label(answer)[field] === "2").length, answered.length);
    return {
      "Set-up": name,
      "n (answerable)": answerable.length,
      "Wrongly refused": percent(answerable.filter(isRefused).length, answerable.length),
      "n (answered)": answered.length,
      "Fully grounded": rated("grounded"),
      "Fully correct": rated("correct"),
      "n (off-topic)": offTopic.length,
      "Off-topic refused": percent(offTopic.filter(isRefused).length, offTopic.length),
    };
  };
  const rows = Object.entries(CONDITIONS).map(([condition, { label: name }]) =>
    row(
      name,
      outputs.filter((output) => output.condition === condition),
    ),
  );
  const evaluated = outputs
    .filter((output) => output.condition === SELF_EVALUATED.from)
    .map((output) => ({ ...output, isBlocked: output.metadata.passed === false }));
  rows.splice(1, 0, row(SELF_EVALUATED.label, evaluated));
  return {
    name: "tutor",
    caption:
      "Tutor answers as rated by two people, with 95% Wilson intervals. Grounded and correct are shares of the answered answerable questions",
    rows,
  };
};

export const quizTable = ({ outputs, agreed }) => {
  const labelled = outputs.filter(({ question }) => question);
  const groups = {
    "All questions": labelled,
    "Kept by the filter": labelled.filter(({ passedFilter }) => passedFilter),
  };
  const passes = (output, names) =>
    names.every((name) => agreed.get(blindId(output.id))[name] === "1");
  const names = FIELDS.quiz.map(({ name }) => name);
  return {
    name: "quiz",
    caption: "Quiz questions as rated by two people, with 95% Wilson intervals",
    rows: Object.entries(groups).map(([name, items]) => {
      const share = (fields) =>
        percent(items.filter((item) => passes(item, fields)).length, items.length);
      return {
        Questions: name,
        n: items.length,
        "Correct key": share(["keyCorrect"]),
        "One correct option": share(["singleCorrect"]),
        Clear: share(["clear"]),
        "Supported by the passage": share(["supported"]),
        "All four": share(names),
      };
    }),
  };
};
