// SPDX-License-Identifier: MIT
/**
 * Turns generated courses into cases: what the application knows about one student, and
 * the truth that is used only for scoring.
 */
import { buildDataset, toScoredEvent } from "../../backend/synthetic/dataset.js";
import { createRandom } from "../../backend/synthetic/random.js";

const COURSES = 4;
const MATERIALS_PER_TOPIC = 3;
export const MOST_RESULTS = 150;
const OPENED_PER_STUDENT = 5;
const LONG_AGO = 10_000; // days
const DAY = 24 * 60 * 60 * 1000;

const kept = new Map();
/** Conditions of one seed use the same data, so the last few datasets are kept. */
const build = (seed, students, topicsPerCourse) => {
  const key = JSON.stringify([seed, students, topicsPerCourse]);
  if (!kept.has(key)) {
    if (kept.size === 4) kept.delete(kept.keys().next().value);
    kept.set(key, generate(seed, students, topicsPerCourse));
  }
  return kept.get(key);
};

const generate = (seed, students, topicsPerCourse) =>
  buildDataset({
    seed,
    students,
    topicsPerCourse,
    teachers: 1,
    coursesPerTeacher: COURSES,
    enrollmentsPerStudent: 1,
    materialsPerCourse: topicsPerCourse * MATERIALS_PER_TOPIC,
    quizzesPerCourse: 10,
    eventsPerEnrollment: MOST_RESULTS,
  });

/** Skill on each topic after the given results. Each one adds the student's learning rate. */
const skillsAfter = (learner, truth, results) => {
  const skills = new Map(truth.map(({ topicId, skillAtStart }) => [topicId, skillAtStart]));
  for (const { topicId } of results)
    skills.set(topicId, skills.get(topicId) + learner.learningRate);
  return skills;
};

/**
 * The first results of an unrelated student, moved to the topics of this course. Topics
 * have the same places in the quizzes of every course.
 */
const resultsOfAnother = (dataset, index, count, topics) => {
  const [{ course, results }] = dataset.learners[index].enrollments;
  const place = new Map(dataset.courses[course].topics.map((topicId, i) => [topicId, i]));
  return results.slice(0, count).map((result) => ({
    ...result,
    topicId: topics[place.get(result.topicId)],
    daysBeforeEnd: result.daysBeforeEnd + LONG_AGO,
  }));
};

/** The material's or question's tag, as a teacher or the tagger may have left it. */
const disturbTag = (topicId, topics, { missing = 0, wrong = 0 }, random) => {
  const chance = random.next();
  const other = random.pick(topics.filter((topic) => topic !== topicId));
  if (chance < missing) return null;
  return chance < missing + wrong ? other : topicId;
};

/** 2 for materials on the truly weakest topic, 1 for the second weakest. */
const gradesOf = (materials, skills) => {
  const [weakest, second] = [...skills].sort((a, b) => a[1] - b[1]).map(([topicId]) => topicId);
  const grade = (topicId) => (topicId === weakest ? 2 : topicId === second ? 1 : 0);
  return {
    weakest,
    grades: new Map(materials.map(({ _id, topicId }) => [_id, grade(topicId)])),
  };
};

/**
 * @param {object} options
 * @param {string} options.seed
 * @param {number} options.students
 * @param {number} [options.results] - Results per student. The first ones are used, so
 *   conditions with different numbers have the same students.
 * @param {number} [options.topics] - Topics per course
 * @param {{missing?: number, wrong?: number}} [options.materialTags] - Shares disturbed
 * @param {{missing?: number, wrong?: number}} [options.questionTags]
 * @param {boolean} [options.change] - Halfway, every student's strengths are drawn again
 * @returns {Array<{id: string, events: object[], materials: object[],
 *   popularity: Map<string, number>, weakest: string, grades: Map<string, number>}>}
 */
export const buildCases = ({
  seed,
  students,
  results: count = 35,
  topics: topicsPerCourse = 6,
  materialTags = {},
  questionTags = {},
  change = false,
}) => {
  const dataset = build(seed, students, topicsPerCourse);
  const before = change ? build(`${seed}/before`, students, topicsPerCourse) : null;

  const courses = dataset.courses.map(({ topics, materials, quizzes }, index) => {
    const random = createRandom(`${seed}/evaluation/course/${index}`);
    // Uploaded in a random order, or "newest" would always mean the same topics
    const uploaded = random.shuffle(materials.map((_material, i) => i));
    const tagged = materials.map(({ topicId, title }, i) => {
      const tag = disturbTag(topicId, topics, materialTags, random);
      return {
        _id: `m${String(i).padStart(2, "0")}`,
        title,
        topicId,
        createdAt: new Date(uploaded[i] * DAY),
        topicTags: tag ? [{ topicId: tag, source: "manual", confidence: 1 }] : [],
      };
    });
    const questionTopics = quizzes.map(({ questions }) =>
      questions.map(({ topicId }) => disturbTag(topicId, topics, questionTags, random)),
    );
    return { topics, materials: tagged, questionTopics, opened: new Map() };
  });

  return dataset.learners.map((learner, index) => {
    const random = createRandom(`${seed}/evaluation/student/${index}`);
    const [{ course: courseIndex, results: all, truth }] = learner.enrollments;
    const course = courses[courseIndex];

    const now = all.slice(0, change ? Math.ceil(count / 2) : count);
    const skills = skillsAfter(learner, truth, now);
    const earlier = change
      ? resultsOfAnother(before, index, count - now.length, course.topics)
      : [];

    const events = [...earlier, ...now].flatMap((result) => {
      const topicId =
        result.quiz === undefined
          ? disturbTag(result.topicId, course.topics, questionTags, random)
          : course.questionTopics[result.quiz][result.question];
      // A result without a topic is not used, as in the application
      return topicId ? [toScoredEvent({ ...result, topicId })] : [];
    });

    const { weakest, grades } = gradesOf(course.materials, skills);
    // Made up, because the generator has no openings: half on the student's weakest topic
    for (let i = 0; i < OPENED_PER_STUDENT; i += 1) {
      const wanted = i % 2 === 0 ? course.materials.filter((m) => m.topicId === weakest) : [];
      const { _id } = random.pick(wanted.length ? wanted : course.materials);
      course.opened.set(_id, (course.opened.get(_id) || 0) + 1);
    }
    return {
      id: `${seed}/${index}`,
      events,
      materials: course.materials,
      popularity: course.opened,
      weakest,
      grades,
    };
  });
};
