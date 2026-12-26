// SPDX-License-Identifier: MIT
/** Which questions and passages the tutor and quiz evaluations use. Fixed by a seed. */
import { MIN_CHUNK_LENGTH } from "../../backend/services/quizGeneratorService.js";
import { shuffled } from "./statistics.js";

const TUTOR_QUESTIONS = { answerable: 24, "off-topic": 12 };
const QUIZ_PASSAGES = 40;

export const tutorQuestions = (questions) =>
  Object.entries(TUTOR_QUESTIONS).flatMap(([kind, count]) =>
    shuffled(questions.filter((q) => q.kind === kind && q.split === "test")).slice(0, count),
  );

/** Passages long enough for the quiz generator, taken from each chapter in turn. */
export const quizPassages = (passages) => {
  const chapters = new Map();
  for (const passage of shuffled(passages.filter((p) => p.text.length >= MIN_CHUNK_LENGTH))) {
    const id = passage.material._id;
    chapters.set(id, [...(chapters.get(id) || []), passage]);
  }
  const queues = [...chapters.keys()].sort().map((id) => chapters.get(id));
  return Array.from({ length: Math.max(...queues.map((q) => q.length)) }, (_, round) =>
    queues.map((queue) => queue[round]).filter(Boolean),
  )
    .flat()
    .slice(0, QUIZ_PASSAGES);
};
