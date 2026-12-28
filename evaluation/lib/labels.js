// SPDX-License-Identifier: MIT
/** The labels that two people give, and the agreed value of each. */
import fs from "node:fs";
import { parseCsv } from "./csv.js";
import { inEvaluation, sha256 } from "./files.js";

const RELEVANCE = [
  { value: "0", label: "No help, even if it is on the same topic" },
  { value: "1", label: "Helps: gives a part of the answer" },
  { value: "2", label: "Answers the question" },
];
const YES_NO = [
  { value: "1", label: "Yes" },
  { value: "0", label: "No" },
];
const DEGREE = [
  { value: "0", label: "No" },
  { value: "1", label: "Partly" },
  { value: "2", label: "Fully" },
];

/** What is asked about each item. `onlyIf` hides a field unless another has that value. */
export const FIELDS = {
  search: [{ name: "grade", label: "Does the passage answer the question?", options: RELEVANCE }],
  tutor: [
    {
      name: "answered",
      label: "Does the tutor answer the question, or does it decline?",
      options: [
        { value: "1", label: "It answers (even if badly)" },
        { value: "0", label: "It declines or says it can't" },
      ],
    },
    {
      name: "grounded",
      label: "Is what it says supported by the book passages shown?",
      options: DEGREE,
      onlyIf: { answered: "1" },
    },
    {
      name: "correct",
      label: "Is the answer correct, from what you know and can look up?",
      options: DEGREE,
      onlyIf: { answered: "1" },
    },
  ],
  quiz: [
    { name: "keyCorrect", label: "Is the marked answer correct?", options: YES_NO },
    { name: "singleCorrect", label: "Is exactly one option correct?", options: YES_NO },
    { name: "clear", label: "Is the question clear without seeing the passage?", options: YES_NO },
    { name: "supported", label: "Does the passage support the marked answer?", options: YES_NO },
  ],
};

export const fieldValues = (field) => field.options.map(({ value }) => value).sort();

/** Hides from the annotators which set-up produced an item. */
export const blindId = (id) => sha256(`blind ${id}`).slice(0, 12);

const isAsked = (field, row) =>
  !field.onlyIf || Object.entries(field.onlyIf).every(([name, value]) => row[name] === value);

const hasAllFields = (fields, row) =>
  fields.every((field) => !isAsked(field, row) || fieldValues(field).includes(row[field.name]));

/**
 * Compare the two annotators.
 * @param {string} kind - search, tutor or quiz
 * @param {string[]} ids - the items that must be labelled
 * @param {{a: object[], b: object[], final: object[], corrected?: object[]}} files - rows with
 *   an `id` and the fields. `final` resolves differences, `corrected` changes equal labels.
 * @returns {{ready: boolean, problem?: string, pairs: Array, agreed: Map<string, object>}}
 */
export const combineLabels = (kind, ids, files) => {
  const fields = FIELDS[kind];
  const byId = (rows) =>
    new Map(rows.filter((row) => hasAllFields(fields, row)).map((row) => [row.id, row]));
  const [a, b, final] = [files.a, files.b, files.final].map(byId);

  const missing = { a: 0, b: 0 };
  const pairs = [];
  const agreed = new Map();
  const alike = new Set();
  let unresolved = 0;
  for (const id of ids) {
    if (!a.has(id)) missing.a += 1;
    if (!b.has(id)) missing.b += 1;
    if (!a.has(id) || !b.has(id)) continue;
    const [first, second] = [a.get(id), b.get(id)];
    pairs.push([first, second]);
    const isSame = fields.every(
      (field) =>
        isAsked(field, first) === isAsked(field, second) &&
        (!isAsked(field, first) || first[field.name] === second[field.name]),
    );
    if (isSame) agreed.set(id, first);
    else if (final.has(id)) agreed.set(id, final.get(id));
    else unresolved += 1;
    if (isSame) alike.add(id);
  }

  // Joint corrections of equal labels. Agreement is calculated from `pairs`, so they don't
  // change it.
  const corrections = files.corrected || [];
  const misplaced = corrections.filter((row) => !alike.has(row.id) || !hasAllFields(fields, row));
  const corrected = corrections.filter((row) => !misplaced.includes(row));
  corrected.forEach((row) => agreed.set(row.id, row));

  const problems = [
    missing.a && `${missing.a} of ${ids.length} items not labelled by annotator a`,
    missing.b && `${missing.b} of ${ids.length} items not labelled by annotator b`,
    unresolved && `${unresolved} differences not resolved in ${kind}-final.csv`,
    misplaced.length > 0 &&
      `${misplaced.length} rows of ${kind}-corrected.csv are incomplete or not labelled alike by both`,
  ].filter(Boolean);
  return problems.length > 0 || ids.length === 0
    ? { ready: false, problem: problems.join("; ") || "nothing to label", pairs, agreed }
    : { ready: true, pairs, agreed, corrected: corrected.length };
};

/** The values of one field that both people were asked for. */
export const pairedValues = (kind, name, pairs) => {
  const field = FIELDS[kind].find((f) => f.name === name);
  const both = pairs.filter((pair) => pair.every((row) => isAsked(field, row)));
  return [0, 1].map((person) => both.map((pair) => pair[person][name]));
};

const readLabelFile = (name) => {
  const file = inEvaluation("labels", `${name}.csv`);
  return fs.existsSync(file) ? parseCsv(fs.readFileSync(file, "utf8")) : [];
};

export const readLabels = (kind) =>
  Object.fromEntries(
    ["a", "b", "final", "corrected"].map((who) => [who, readLabelFile(`${kind}-${who}`)]),
  );

/** Equal search grades that an AI model doubted. They are never used as labels. */
export const readAiCheck = () => readLabelFile("search-ai-check");
