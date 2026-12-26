// SPDX-License-Identifier: MIT
import test, { before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  createCourse,
  createMaterial,
  createUser,
  LearningEvent,
  Quiz,
  TopicMastery,
  TopicTaxonomy,
} from "./setup.js";
import { MASTERY_VERSION } from "../../config/masteryConfig.js";
import { recalculateMastery, repairTopicTags } from "../../services/learningRecordRepair.js";

const NOTES = "The smallest key is always kept at the root, so reading it takes constant time.";
let student, course, quiz;

const answer = (question, fields = {}) => ({
  student: student._id,
  course: course._id,
  topicId: "unknown_topic",
  sourceType: "quiz",
  sourceId: quiz._id,
  questionId: question._id,
  eventType: "question_attempt",
  isCorrect: true,
  eventTimestamp: new Date("2026-01-01"),
  ...fields,
});

before(async () => {
  const teacher = await createUser("teacher");
  student = await createUser("student");
  course = await createCourse(teacher);
  await TopicTaxonomy.create({
    course: course._id,
    unitId: "u",
    unitName: "U",
    topicId: "sorting",
    topicName: "Sorting",
    slug: "sorting",
  });
  await createMaterial(course, teacher, NOTES, {
    topicTags: [{ topicId: "heaps", confidence: 0.9, source: "manual" }],
  });
  const options = ["a", "b", "c", "d"];
  const unknown = [{ topicId: "unknown_topic", source: "auto", confidence: 0.6 }];
  quiz = await Quiz.create({
    course: course._id,
    createdBy: teacher._id,
    title: "Old quiz",
    totalQuestions: 4,
    questions: [
      { questionText: "Where?", sourceChunk: NOTES.slice(0, 60), topicTags: unknown },
      { questionText: "Is sorting stable?", topicTags: unknown },
      { questionText: "Why?", topicTags: unknown },
      { questionText: "Known", topicTags: [{ topicId: "linked_lists", source: "manual" }] },
    ].map((question) => ({ ...question, options, correctAnswer: 0 })),
  });

  const attemptId = new mongoose.Types.ObjectId();
  const [first, second, , fourth] = quiz.questions;
  await LearningEvent.collection.insertMany([
    answer(first, { metadata: { attemptId } }),
    answer(first, { metadata: { quizAttemptId: String(attemptId) } }),
    answer(second, { metadata: { quizAttemptId: "only-reported-by-the-page" } }),
    answer(fourth, { topicId: "linked_lists" }),
  ]);
  await TopicMastery.create(
    ["unknown_topic", "gone"].map((topicId) => ({
      student: student._id,
      course: course._id,
      topicId,
      masteryScore: 0.1,
    })),
  );
});

const topics = async () =>
  (await Quiz.findById(quiz._id)).questions.map((q) => q.topicTags.map((tag) => tag.topicId));

test("a dry run changes nothing", async () => {
  const saved = async () =>
    JSON.stringify([await topics(), await LearningEvent.find(), await TopicMastery.find()]);
  const before = await saved();
  const { repaired, untagged } = await repairTopicTags({ dryRun: true });
  assert.deepEqual([repaired, untagged.length], [2, 1]);
  assert.equal((await recalculateMastery({ dryRun: true })).repeatedAnswers, 1);
  assert.equal(await saved(), before);
});

test("old questions get the topic of their source, and the rest are listed", async () => {
  const { questions, repaired, untagged } = await repairTopicTags();
  assert.deepEqual([questions, repaired], [4, 2]);
  assert.deepEqual(await topics(), [["heaps"], ["sorting"], [], ["linked-lists"]]);
  assert.deepEqual(untagged, [
    { course: course.courseNo, quiz: "Old quiz", question: 3, text: "Why?" },
  ]);
  assert.deepEqual((await LearningEvent.distinct("topicId")).sort(), [
    "heaps",
    "linked-lists",
    "sorting",
  ]);
  const again = await repairTopicTags();
  assert.deepEqual([again.repaired, again.resultsMoved, again.renamedTopics], [0, 0, 0]);
});

test("mastery is recalculated without answers that were recorded twice", async () => {
  const summary = await recalculateMastery();
  assert.equal(summary.repeatedAnswers, 1);
  const read = async () =>
    (await TopicMastery.find().sort("topicId").lean()).map((row) => [
      row.topicId,
      row.modelVersion,
      row.stats.attempts,
      Number(row.masteryScore.toFixed(4)),
    ]);
  const scores = await read();
  assert.deepEqual(
    scores,
    ["heaps", "linked-lists", "sorting"].map((id) => [id, MASTERY_VERSION, 1, 0.6667]),
  );
  assert.equal((await recalculateMastery()).repeatedAnswers, 0);
  assert.deepEqual(await read(), scores, "repeating it changes nothing");
});
