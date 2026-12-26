// SPDX-License-Identifier: MIT
/**
 * Builds a synthetic dataset from a seed, without a database. The admin page, the
 * command line and the evaluation all use buildDataset(), so they see the same data.
 */
import crypto from "node:crypto";
import { createLearner, startCourse } from "./learner.js";
import { createRandom } from "./random.js";
import { TOPICS } from "./topics.js";

/** Change this when the same seed no longer gives the same data. */
export const GENERATOR_VERSION = "1";

export const TOPICS_PER_COURSE = 6;
const QUESTIONS_PER_QUIZ = 10;
const DAYS_BETWEEN_SESSIONS = 3;

/** Default, smallest and largest value of each size. */
export const SIZES = {
  teachers: [3, 1, 20],
  students: [60, 5, 2000],
  coursesPerTeacher: [2, 1, 8],
  materialsPerCourse: [8, 1, 40],
  quizzesPerCourse: [3, 1, 20],
  eventsPerEnrollment: [35, 5, 150],
  enrollmentsPerStudent: [2, 1, 8],
};

export const readSizes = (options = {}) =>
  Object.fromEntries(
    Object.entries(SIZES).map(([name, [fallback, min, max]]) => {
      const value = options[name];
      const wanted = value === undefined || value === "" ? fallback : Math.trunc(Number(value));
      return [name, Math.max(min, Math.min(Number.isNaN(wanted) ? fallback : wanted, max))];
    }),
  );

const topicById = new Map(TOPICS.map((topic) => [topic.topicId, topic]));

/** Neighbouring courses share some topics. */
const courseTopics = (index, count) =>
  Array.from({ length: count }, (_, i) => TOPICS[(index + 1 + i) % TOPICS.length].topicId);

const sentences = (facts) => facts.map((fact) => fact.sentence).join(" ");

/** Different kinds of material on one topic, so that they don't all have the same text. */
const MATERIAL_KINDS = [
  { type: "Lecture Notes", name: "Notes", facts: (facts) => facts },
  { type: "Slides", name: "Slides, part 1", facts: (facts) => facts.slice(0, 3) },
  { type: "Slides", name: "Slides, part 2", facts: (facts) => facts.slice(3) },
  { type: "Lecture Notes", name: "Worked questions", facts: (facts) => facts, asQuestions: true },
];

const buildMaterials = (topicIds, count) =>
  Array.from({ length: count }, (_, index) => {
    const topic = topicById.get(topicIds[index % topicIds.length]);
    const round = Math.floor(index / topicIds.length);
    const kind = MATERIAL_KINDS[round % MATERIAL_KINDS.length];
    const facts = kind.facts(topic.facts);
    const paragraphs = kind.asQuestions
      ? facts.map((fact) => `${fact.question} ${fact.sentence}`)
      : [sentences(facts.slice(0, 3)), sentences(facts.slice(3))].filter(Boolean);
    return {
      topicId: topic.topicId,
      title: `Synthetic material ${index + 1}: ${topic.name} (${kind.name})`,
      type: kind.type,
      paragraphs: [`${topic.name}. ${topic.intro}`, ...paragraphs],
    };
  });

const buildQuizzes = (topicIds, count, random) => {
  const used = new Map();
  let position = 0;
  return Array.from({ length: count }, () => ({
    questions: Array.from({ length: QUESTIONS_PER_QUIZ }, () => {
      const topicId = topicIds[position++ % topicIds.length];
      const { facts } = topicById.get(topicId);
      const nth = used.get(topicId) || 0;
      used.set(topicId, nth + 1);
      const fact = facts[nth % facts.length];
      const options = random.shuffle([fact.answer, ...fact.wrong]);
      return {
        topicId,
        questionText: fact.question,
        options,
        correctAnswer: options.indexOf(fact.answer),
        explanation: fact.sentence,
        difficulty: fact.difficulty,
      };
    }),
  }));
};

/** Quizzes and assignments in turn, until the student has the wanted number of results. */
const simulateCourse = ({ learner, course, count, random }) => {
  const state = startCourse(learner, course.topics);
  const results = [];
  let session = 0;

  while (results.length < count) {
    const moment = { session, hours: Number(random.between(0, 24).toFixed(2)) };
    if (session % 2 === 0) {
      const round = Math.floor(session / 2);
      const quiz = round % course.quizzes.length;
      for (const [question, { topicId, difficulty }] of course.quizzes[quiz].questions.entries()) {
        if (results.length === count) break;
        const isCorrect = state.answer(random, topicId, difficulty);
        results.push({
          ...moment,
          topicId,
          quiz,
          question,
          attempt: Math.floor(round / course.quizzes.length) + 1,
          difficulty,
          score: Number(isCorrect),
          seconds: Math.round(random.between(20, 100)),
        });
      }
    } else {
      const topicId = random.pick(course.topics);
      results.push({ ...moment, topicId, score: state.submitAssignment(random, topicId) });
    }
    session += 1;
  }

  // How long before the end of the data each result happened
  const daysBeforeEnd = ({ session: s, hours }) =>
    Number(((session - s) * DAYS_BETWEEN_SESSIONS - hours / 24).toFixed(4));
  return {
    results: results.map(({ session: _session, hours, ...result }) => ({
      ...result,
      daysBeforeEnd: daysBeforeEnd({ session: _session, hours }),
    })),
    truth: state.truth(),
  };
};

/** One hash for the whole dataset. It is fed in parts, because the data can be large. */
const checksumOf = (dataset) => {
  const hash = crypto.createHash("sha256");
  const add = (part) => hash.update(JSON.stringify(part)).update("\n");
  add([dataset.generatorVersion, dataset.seed, dataset.sizes]);
  if (dataset.topicsPerCourse !== TOPICS_PER_COURSE) add(dataset.topicsPerCourse);
  dataset.courses.forEach(add);
  dataset.learners.forEach(add);
  return hash.digest("hex");
};

/**
 * @param {object} options - A seed, any of SIZES, and for experiments `topicsPerCourse`
 * @returns {object} Courses with materials and quizzes, and learners with their results and
 *   true strengths. Times are relative to the end of the data.
 */
export const buildDataset = ({ seed, topicsPerCourse = TOPICS_PER_COURSE, ...options }) => {
  const name = String(seed ?? "").trim();
  if (!name) throw new Error("A seed is required");
  if (!(topicsPerCourse >= 1 && topicsPerCourse <= TOPICS.length))
    throw new Error(`topicsPerCourse must be between 1 and ${TOPICS.length}`);
  const sizes = readSizes(options);

  const courses = Array.from({ length: sizes.teachers * sizes.coursesPerTeacher }, (_, index) => {
    const topics = courseTopics(index, topicsPerCourse);
    return {
      teacher: Math.floor(index / sizes.coursesPerTeacher),
      topics,
      materials: buildMaterials(topics, sizes.materialsPerCourse),
      quizzes: buildQuizzes(
        topics,
        sizes.quizzesPerCourse,
        createRandom(`${name}/course/${index}`),
      ),
    };
  });

  const learners = Array.from({ length: sizes.students }, (_, index) => {
    const random = createRandom(`${name}/student/${index}`);
    const learner = createLearner(
      random,
      TOPICS.map((topic) => topic.topicId),
    );
    const enrolled = random
      .shuffle(courses.map((_course, i) => i))
      .slice(0, sizes.enrollmentsPerStudent);
    return {
      ability: learner.ability,
      learningRate: learner.learningRate,
      enrollments: enrolled.map((course) => ({
        course,
        ...simulateCourse({
          learner,
          course: courses[course],
          count: sizes.eventsPerEnrollment,
          random,
        }),
      })),
    };
  });

  const dataset = {
    synthetic: true,
    generatorVersion: GENERATOR_VERSION,
    seed: name,
    sizes,
    topicsPerCourse,
    courses,
    learners,
  };
  return { ...dataset, checksum: checksumOf(dataset) };
};

/** A result as the fields of a learning event that the mastery score reads. */
export const toScoredEvent = (result, end = new Date(0)) => {
  const isQuiz = result.quiz !== undefined;
  return {
    topicId: result.topicId,
    sourceType: isQuiz ? "quiz" : "assignment",
    eventType: isQuiz ? "question_attempt" : "assignment_attempt",
    isCorrect: result.score >= 0.5,
    rawScore: result.score,
    normalizedScore: result.score,
    difficulty: result.difficulty || "medium",
    timeSpentSec: result.seconds || 0,
    attemptNo: result.attempt || 1,
    eventTimestamp: new Date(end.getTime() - result.daysBeforeEnd * 24 * 60 * 60 * 1000),
  };
};
