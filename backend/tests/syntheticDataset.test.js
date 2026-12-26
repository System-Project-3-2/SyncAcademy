// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { buildDataset, TOPICS_PER_COURSE, toScoredEvent } from "../synthetic/dataset.js";
import { chanceOfRightAnswer } from "../synthetic/learner.js";
import { TOPICS } from "../synthetic/topics.js";
import { scoreTopic } from "../utils/ktMasteryEngine.js";

const SMALL = {
  teachers: 1,
  students: 20,
  coursesPerTeacher: 2,
  materialsPerCourse: 12,
  quizzesPerCourse: 2,
  eventsPerEnrollment: 25,
  enrollmentsPerStudent: 1,
};

test("the same seed gives identical data, and another seed doesn't", () => {
  const first = buildDataset({ seed: 7, ...SMALL });
  assert.deepEqual(buildDataset({ seed: "7", ...SMALL }), first);
  assert.match(first.checksum, /^[0-9a-f]{64}$/);
  assert.notEqual(buildDataset({ seed: 8, ...SMALL }).checksum, first.checksum);
  assert.notEqual(buildDataset({ seed: 7, ...SMALL, students: 21 }).checksum, first.checksum);
  assert.throws(() => buildDataset({}), /seed/);
});

test("the number of topics in a course can be chosen for experiments", () => {
  const topicsOf = (topicsPerCourse) =>
    buildDataset({ seed: 7, ...SMALL, topicsPerCourse }).courses.map(({ topics }) => topics.length);
  assert.deepEqual(topicsOf(9), [9, 9]);
  assert.deepEqual(topicsOf(undefined), [TOPICS_PER_COURSE, TOPICS_PER_COURSE]);
  const checksum = (topicsPerCourse) =>
    buildDataset({ seed: 7, ...SMALL, topicsPerCourse }).checksum;
  assert.notEqual(checksum(9), checksum(6));
  assert.equal(checksum(6), checksum(undefined));
  assert.throws(() => topicsOf(13), /topicsPerCourse/);
});

test("more students don't change the ones that were there", () => {
  const many = buildDataset({ seed: 7, ...SMALL, students: 40 });
  assert.deepEqual(many.learners.slice(0, 20), buildDataset({ seed: 7, ...SMALL }).learners);
});

test("sizes are kept within limits, and the data is labelled", () => {
  const { sizes, synthetic, learners } = buildDataset({
    seed: 1,
    ...SMALL,
    students: 1,
    eventsPerEnrollment: "abc",
  });
  assert.deepEqual([sizes.students, sizes.eventsPerEnrollment, synthetic], [5, 35, true]);
  assert.ok(learners.every((l) => l.enrollments.every((e) => e.results.length === 35)));
});

test("each question can be answered from the notes on its topic", () => {
  const { courses } = buildDataset({ seed: 1, ...SMALL });
  for (const { topics, materials, quizzes } of courses) {
    assert.equal(topics.length, TOPICS_PER_COURSE);
    for (const { questions } of quizzes) {
      for (const question of questions) {
        assert.equal(new Set(question.options).size, 4);
        assert.ok(question.explanation.length > 20);
        assert.ok(
          materials.some(
            ({ topicId, paragraphs }) =>
              topicId === question.topicId && paragraphs.join(" ").includes(question.explanation),
          ),
        );
      }
    }
    const texts = materials.map((material) => material.paragraphs.join());
    assert.equal(new Set(texts).size, texts.length, "materials differ");
  }
  assert.ok(TOPICS.every((topic) => topic.facts.length === 6));
});

test("ability, difficulty, guessing and slips decide an answer", () => {
  assert.ok(chanceOfRightAnswer(0, "easy") > chanceOfRightAnswer(0, "hard"));
  assert.ok(chanceOfRightAnswer(1, "medium") > chanceOfRightAnswer(0, "medium"));
  assert.ok(Math.abs(chanceOfRightAnswer(-50, "medium") - 0.25) < 0.001, "guessing");
  assert.ok(Math.abs(chanceOfRightAnswer(50, "medium") - 0.95) < 0.001, "slips");
  for (const { learningRate, enrollments } of buildDataset({ seed: 2, ...SMALL }).learners) {
    for (const { truth } of enrollments) {
      assert.ok(truth.some((t) => t.skillAtEnd > t.skillAtStart) || learningRate === 0);
    }
  }
});

/** How often the topic with the lowest mastery score is truly the weakest. */
const recovery = (seed, eventsPerEnrollment) => {
  const { learners } = buildDataset({
    seed,
    teachers: 1,
    students: 200,
    coursesPerTeacher: 1,
    materialsPerCourse: 1,
    quizzesPerCourse: 6,
    enrollmentsPerStudent: 1,
    eventsPerEnrollment,
  });
  const lowest = (items, field) =>
    items.reduce((min, item) => (item[field] < min[field] ? item : min)).topicId;

  const found = learners.filter(({ enrollments: [{ results, truth }] }) => {
    const scores = truth.map(({ topicId }) => ({
      topicId,
      mastery: scoreTopic(results.filter((r) => r.topicId === topicId).map((r) => toScoredEvent(r)))
        .mastery,
    }));
    return lowest(scores, "mastery") === lowest(truth, "skillAtEnd");
  });
  return found.length / learners.length;
};

test("the weakest topic is recovered far above chance, and better with more results", (t) => {
  const seeds = [101, 102, 103, 104, 105];
  const average = (count) =>
    seeds.reduce((sum, seed) => sum + recovery(seed, count), 0) / seeds.length;
  const chance = 1 / TOPICS_PER_COURSE;

  for (const seed of seeds) {
    const share = recovery(seed, 35);
    assert.ok(share > 2 * chance, `seed ${seed}: ${share}`);
  }
  const [few, some, many] = [12, 35, 150].map(average);
  t.diagnostic(`recovered with 12, 35 and 150 results: ${few}, ${some}, ${many}`);
  assert.ok(few > chance && some > few + 0.03 && many > some + 0.1, `${few} ${some} ${many}`);
});
