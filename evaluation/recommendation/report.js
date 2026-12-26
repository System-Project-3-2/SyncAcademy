// SPDX-License-Identifier: MIT
/** Tables and figures from the scores of every seed. */
import { bootstrapInterval, holm, mean, pairedTest } from "../lib/statistics.js";
import {
  CONDITIONS,
  HALF_LIVES,
  MAIN,
  RECENCY_CASES,
  RECENCY_RESULTS,
  recencyKey,
  RESULT_COUNTS,
  resultsKey,
  SAME_AS_MAIN,
  SEEDS,
  STUDENTS,
  TAG_PROBLEMS,
  TAG_SHARES,
  tagsKey,
  TOPIC_COUNTS,
  topicsKey,
} from "./conditions.js";
import { METHODS } from "./methods.js";
import { METRICS } from "./score.js";

const OURS = "ours";
const FIGURE_METRIC = "nDCG@5";
const SIZE = `${SEEDS.length} seeds with ${STUDENTS} simulated students each`;
const INTERVAL = "mean and 95% bootstrap interval over seeds";

const fixed = (value, digits = 3) => {
  const text = value.toFixed(digits);
  return Number(text) === 0 ? text.replace("-", "") : text;
};
const withInterval = (values) => {
  const [low, high] = bootstrapInterval(values);
  return `${fixed(mean(values))} [${fixed(low)}, ${fixed(high)}]`;
};

/**
 * @param {Array<object>} scores - For each seed: condition, method, metric, mean
 * @returns {(condition: string, method: string, metric: string) => number[]}
 */
const reader = (scores) => (condition, method, metric) =>
  scores.map((seed) => seed[condition][method][metric]);

const metricCells = (valuesOf, condition, method) =>
  Object.fromEntries(
    Object.keys(METRICS).map((metric) => [
      metric,
      withInterval(valuesOf(condition, method, metric)),
    ]),
  );

const difference = (valuesOf, condition, metric, method) => {
  const ours = valuesOf(condition, OURS, metric);
  const other = valuesOf(condition, method, metric);
  return { values: ours.map((value, i) => value - other[i]), p: pairedTest(ours, other) };
};

export const makeTables = (scores) => {
  const valuesOf = reader(scores);
  const others = Object.keys(METHODS).filter((method) => method !== OURS);
  /** One row for each condition and method. */
  const grid = (conditions, methods) =>
    conditions.flatMap(({ key, cells }) =>
      methods.map((method) => ({
        ...cells,
        Method: METHODS[method].label,
        ...metricCells(valuesOf, key, method),
      })),
    );
  const conditions = Object.keys(CONDITIONS).filter((key) => !SAME_AS_MAIN.includes(key));
  const main = ["random", "popular", "accuracy", OURS, "weakOnly"];

  return [
    {
      name: "recommendation",
      caption: `Recommended materials for simulated students, 35 results each, 6 topics: ${INTERVAL}, ${SIZE}. Openings, which decide what is popular, are made up`,
      rows: Object.keys(METHODS).map((method) => ({
        Method: METHODS[method].label,
        n: SEEDS.length * STUDENTS,
        ...metricCells(valuesOf, MAIN, method),
      })),
    },
    {
      name: "recommendation-comparisons",
      caption: `SyncAcademy minus each other method, ${SIZE}. Paired randomisation test over seeds, with Holm's correction for each metric`,
      rows: Object.keys(METRICS).flatMap((metric) => {
        const compared = others.map((method) => difference(valuesOf, MAIN, metric, method));
        const adjusted = holm(compared.map(({ p }) => p));
        return others.map((method, i) => ({
          Metric: metric,
          "Compared with": METHODS[method].label,
          "n (seeds)": SEEDS.length,
          Difference: withInterval(compared[i].values),
          p: fixed(compared[i].p, 4),
          "p (Holm)": fixed(adjusted[i], 4),
        }));
      }),
    },
    {
      name: "recommendation-results",
      caption: `Few and many results, including new students: ${INTERVAL}, ${SIZE}`,
      rows: grid(
        RESULT_COUNTS.map((count) => ({
          key: resultsKey(count),
          cells: { "Results per student": count },
        })),
        main,
      ),
    },
    {
      name: "recommendation-topics",
      caption: `Number of topics in a course, 3 materials on each: ${INTERVAL}, ${SIZE}`,
      rows: grid(
        TOPIC_COUNTS.map((count) => ({ key: topicsKey(count), cells: { Topics: count } })),
        main,
      ),
    },
    {
      name: "recommendation-tags",
      caption: `Missing and wrong topic tags: ${INTERVAL}, ${SIZE}`,
      rows: grid(
        TAG_PROBLEMS.flatMap((tag) =>
          TAG_SHARES.filter((share) => share > 0).map((share) => ({
            key: tagsKey(tag, share),
            cells: { Problem: tag.label, Share: `${share * 100}%` },
          })),
        ),
        ["accuracy", OURS, "weakOnly"],
      ),
    },
    {
      name: "recommendation-recency",
      caption: `Half-life of the mastery score, ${RECENCY_RESULTS} results per student: ${INTERVAL}, ${SIZE}. The application uses 10`,
      rows: grid(
        RECENCY_CASES.flatMap((recency) =>
          HALF_LIVES.map((halfLife) => ({
            key: recencyKey(recency, halfLife),
            cells: {
              Students: recency.label,
              "Half-life": halfLife === Infinity ? "none" : halfLife,
            },
          })),
        ),
        [OURS, "weakOnly"],
      ),
    },
    {
      name: "recommendation-not-best",
      caption: `Every condition where another method has a higher mean ${FIGURE_METRIC} than SyncAcademy, ${SIZE}. The tests are not corrected for their number`,
      columns: ["Condition", "Better method", "n (seeds)", "Difference", "p"],
      rows: conditions.flatMap((condition) =>
        others
          .map((method) => ({
            method,
            ...difference(valuesOf, condition, FIGURE_METRIC, method),
          }))
          .filter(({ values }) => mean(values) < 0)
          .map(({ method, values, p }) => ({
            Condition: condition,
            "Better method": METHODS[method].label,
            "n (seeds)": SEEDS.length,
            Difference: withInterval(values),
            p: fixed(p, 4),
          })),
      ),
    },
  ];
};

export const makeFigures = (scores) => {
  const valuesOf = reader(scores);
  const point = (condition, method) => {
    const values = valuesOf(condition, method, FIGURE_METRIC);
    return { value: mean(values), interval: bootstrapInterval(values) };
  };
  const yLabel = `${FIGURE_METRIC} (mean, 95% interval)`;
  return [
    {
      name: "recommendation-results",
      title: "Recommendations improve with more results",
      xLabel: "Quiz answers and assignments per student",
      yLabel,
      ticks: RESULT_COUNTS,
      series: [OURS, "accuracy", "weakOnly", "random"].map((method) => ({
        label: METHODS[method].label,
        color: { ours: "blue", accuracy: "orange", weakOnly: "aqua", random: "gray" }[method],
        points: RESULT_COUNTS.map((count) => point(resultsKey(count), method)),
      })),
    },
    {
      name: "recommendation-tags",
      title: "Wrong or missing topic tags make recommendations worse",
      xLabel: "Share of tags that are missing or wrong",
      yLabel,
      ticks: TAG_SHARES.map((share) => `${share * 100}%`),
      series: TAG_PROBLEMS.map((tag, i) => ({
        label: tag.label,
        color: ["blue", "orange", "aqua", "yellow"][i],
        points: TAG_SHARES.map((share) => point(tagsKey(tag, share), OURS)),
      })),
    },
    {
      name: "recommendation-recency",
      title: "Preferring new results helps only when students change",
      xLabel: "Half-life of a result (newer quizzes or assignments)",
      yLabel,
      ticks: HALF_LIVES.map((halfLife) => (halfLife === Infinity ? "none" : halfLife)),
      series: RECENCY_CASES.map((recency, i) => ({
        label: recency.label,
        color: ["blue", "orange"][i],
        points: HALF_LIVES.map((halfLife) => point(recencyKey(recency, halfLife), OURS)),
      })),
    },
  ];
};
