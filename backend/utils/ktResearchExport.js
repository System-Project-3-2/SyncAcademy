// SPDX-License-Identifier: MIT
/**
 * Learning events as a table for research, without names, emails or database ids.
 * ml/README.md describes the columns.
 */
import crypto from "node:crypto";
import { isSyntheticEvent } from "../synthetic/labels.js";
import { toScoredEvent } from "../synthetic/dataset.js";
import { buildFeatureRows } from "./ktFeaturePipeline.js";
import { RESULT_EVENTS } from "./ktMasteryEngine.js";

const DAY = 24 * 60 * 60 * 1000;
const round4 = (value) => (typeof value === "number" ? Number(value.toFixed(4)) : value);

const shuffle = (items) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

/** New names such as "student-0007". In a random order, so that they say nothing. */
const pseudonyms = (ids, prefix, keepOrder) => {
  const unique = [...new Set(ids)];
  return new Map(
    (keepOrder ? unique : shuffle(unique)).map((id, i) => [
      id,
      `${prefix}-${String(i + 1).padStart(4, "0")}`,
    ]),
  );
};

/**
 * @param {Array<object>} events - Learning events
 * @param {object} [options]
 * @param {Set<string>} [options.syntheticUserIds]
 * @param {boolean} [options.excludeSynthetic]
 * @param {boolean} [options.keepOrder] - Only for generated data: the same file each time
 * @returns {Array<object>} One row for each result, from old to new
 */
export const buildResearchRows = (
  events,
  { syntheticUserIds, excludeSynthetic = false, keepOrder = false } = {},
) => {
  const used = events
    .filter(
      (event) =>
        RESULT_EVENTS.includes(event.eventType) &&
        typeof event.isCorrect === "boolean" &&
        !(excludeSynthetic && isSyntheticEvent(event, syntheticUserIds)),
    )
    .sort((a, b) => new Date(a.eventTimestamp) - new Date(b.eventTimestamp));
  if (used.length === 0) return [];

  const students = pseudonyms(
    used.map((e) => String(e.student)),
    "student",
    keepOrder,
  );
  const courses = pseudonyms(
    used.map((e) => String(e.course)),
    "course",
    keepOrder,
  );
  const questions = pseudonyms(
    used.filter((e) => e.questionId).map((e) => String(e.questionId)),
    "question",
    keepOrder,
  );
  const start = new Date(used[0].eventTimestamp).getTime();
  const features = buildFeatureRows(used, { syntheticUserIds });

  return used.map((event, i) => {
    const {
      studentId: _student,
      courseId: _course,
      topicId,
      questionId: _question,
      sourceType,
      eventType: _type,
      eventTimestamp: _time,
      synthetic,
      label_nextCorrect: correct,
      ...history
    } = features[i];
    return {
      student: students.get(String(event.student)),
      course: courses.get(String(event.course)),
      topic: topicId,
      question: questions.get(String(event.questionId)) || "",
      source: sourceType,
      difficulty: event.difficulty || "unknown",
      day: round4((new Date(event.eventTimestamp).getTime() - start) / DAY),
      correct,
      score: round4(event.normalizedScore ?? correct),
      seconds: event.timeSpentSec || 0,
      hint: Number(Boolean(event.hintUsed)),
      synthetic,
      ...Object.fromEntries(Object.entries(history).map(([name, value]) => [name, round4(value)])),
    };
  });
};

/** The results of a generated dataset as learning events. */
export const toLearningEvents = (dataset) =>
  dataset.learners.flatMap(({ enrollments }, student) =>
    enrollments.flatMap(({ course, results }) =>
      results.map((result) => ({
        ...toScoredEvent(result),
        student: `s${student}`,
        course: `c${course}`,
        questionId:
          result.quiz === undefined ? null : `${course}/${result.quiz}/${result.question}`,
        metadata: { synthetic: true },
      })),
    ),
  );

/** Text is quoted when needed, and can't be read as a formula by a spreadsheet. */
const cell = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (rows) => {
  const columns = Object.keys(rows[0] || {});
  return (
    [columns, ...rows.map((row) => columns.map((name) => cell(row[name])))]
      .map((cells) => cells.join(","))
      .join("\n") + "\n"
  );
};
