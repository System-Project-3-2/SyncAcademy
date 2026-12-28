// SPDX-License-Identifier: MIT
/** Repairs topics and mastery scores saved by older versions. Used by scripts in /scripts. */
import mongoose from "mongoose";
import Course from "../models/courseModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import MaterialChunk from "../models/materialChunkModel.js";
import Quiz from "../models/quizModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import { RESULT_EVENTS } from "../utils/ktMasteryEngine.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";
import { isUnknownTopic, normalizeTopicTags, toTopicSlug } from "../utils/topicTagValidation.js";
import { inheritTopicTags, loadTopics } from "./topicTaggingService.js";

/** Move a question's results from the unknown topic to its real ones. */
const moveUnknownResults = async (questionId, tags) => {
  const unknownIds = (await LearningEvent.distinct("topicId", { questionId })).filter(
    isUnknownTopic,
  );
  const filter = { questionId, topicId: { $in: unknownIds } };
  const events = await LearningEvent.find(filter).lean();
  if (!events.length) return 0;

  const [first, ...others] = tags;
  await LearningEvent.insertMany(
    others.flatMap(({ topicId }) => events.map(({ _id, ...event }) => ({ ...event, topicId }))),
  );
  await LearningEvent.updateMany(filter, { $set: { topicId: first.topicId } });
  return events.length;
};

/**
 * Give untagged quiz questions, and those saved as "unknown_topic", the topics of their
 * source material. Those that stay without a topic are returned for the teacher.
 * Also writes the topics of results in the same form as those of materials.
 *
 * @param {object} [options]
 * @param {boolean} [options.dryRun] - Count only, and change nothing
 */
export const repairTopicTags = async ({ dryRun = false } = {}) => {
  const summary = { questions: 0, repaired: 0, resultsMoved: 0, renamedTopics: 0, untagged: [] };

  for await (const course of Course.find().select("courseNo").lean().cursor()) {
    const quizzes = await Quiz.find({ course: course._id });
    if (!quizzes.length) continue;
    const topics = await loadTopics(course._id);
    const materials = await Material.find({ courseNo: course.courseNo }).select("topicTags").lean();
    const tagsOf = new Map(materials.map((m) => [String(m._id), m.topicTags]));
    let chunks; // loaded only for a course that needs them

    /** The material that a question was made from. Older questions kept only some text. */
    const findSource = async ({ sourceMaterial, sourceChunk }) => {
      if (sourceMaterial) return String(sourceMaterial);
      if (!sourceChunk) return "";
      chunks ??= await MaterialChunk.find({ materialId: { $in: materials.map((m) => m._id) } })
        .select("chunkText materialId")
        .lean();
      return String(
        chunks.find((chunk) => chunk.chunkText.startsWith(sourceChunk))?.materialId || "",
      );
    };

    for (const quiz of quizzes) {
      const moves = [];
      let isChanged = false;
      for (const [index, question] of quiz.questions.entries()) {
        summary.questions += 1;
        const saved = question.toObject();
        const tags = normalizeTopicTags(saved.topicTags);
        if (tags.length) {
          const ids = (list) => list.map((tag) => tag.topicId).join();
          if (ids(tags) !== ids(saved.topicTags)) {
            question.topicTags = tags;
            isChanged = true;
          }
          continue;
        }

        const found = await inheritTopicTags({
          question: saved,
          materialTags: tagsOf.get(await findSource(saved)) || [],
          topics,
          taggedBy: quiz.createdBy,
          namesOnly: true,
        });
        if (saved.topicTags.length || found.length) isChanged = true;
        question.topicTags = found;
        if (found.length) {
          summary.repaired += 1;
          moves.push([question._id, found]);
        } else {
          summary.untagged.push({
            course: course.courseNo,
            quiz: quiz.title,
            question: index + 1,
            text: question.questionText,
          });
        }
      }
      if (dryRun || !isChanged) continue;
      // Older quizzes may break newer rules in fields that aren't changed here
      await quiz.save({ validateModifiedOnly: true });
      for (const [questionId, tags] of moves) {
        summary.resultsMoved += await moveUnknownResults(questionId, tags);
      }
    }
  }

  for (const topicId of await LearningEvent.distinct("topicId")) {
    const slug = toTopicSlug(topicId);
    if (!slug || slug === topicId || isUnknownTopic(topicId)) continue;
    summary.renamedTopics += 1;
    if (!dryRun) await LearningEvent.updateMany({ topicId }, { $set: { topicId: slug } });
  }
  return summary;
};

/**
 * The quiz page used to report answers that the server had recorded already.
 * Returns those reports. An answer without a record by the server isn't among them.
 */
const findRepeatedAnswers = async () => {
  const repeated = [];
  const reports = LearningEvent.find({
    eventType: "question_attempt",
    "metadata.quizAttemptId": { $exists: true },
    "metadata.attemptId": { $exists: false },
  }).lean();
  for await (const { _id, student, questionId, metadata } of reports.cursor()) {
    const id = String(metadata.quizAttemptId);
    const ids = mongoose.isValidObjectId(id) ? [id, new mongoose.Types.ObjectId(id)] : [id];
    if (await LearningEvent.exists({ student, questionId, "metadata.attemptId": { $in: ids } })) {
      repeated.push(_id);
    }
  }
  return repeated;
};

/**
 * Calculate every mastery score again with the current formula. It can be repeated.
 * @param {object} [options]
 * @param {boolean} [options.dryRun] - Count only, and change nothing
 */
export const recalculateMastery = async ({ dryRun = false } = {}) => {
  const repeated = await findRepeatedAnswers();
  if (!dryRun) await LearningEvent.deleteMany({ _id: { $in: repeated } });

  const topicsOf = {
    $group: {
      _id: { student: "$student", course: "$course" },
      topicIds: { $addToSet: "$topicId" },
    },
  };
  const groups = new Map();
  for (const rows of [
    await LearningEvent.aggregate([{ $match: { eventType: { $in: RESULT_EVENTS } } }, topicsOf]),
    await TopicMastery.aggregate([topicsOf]), // records whose results are gone are removed
  ]) {
    for (const { _id, topicIds } of rows) {
      const key = `${_id.student}|${_id.course}`;
      const group = groups.get(key) || { ..._id, topicIds: new Set() };
      topicIds.forEach((topicId) => group.topicIds.add(topicId));
      groups.set(key, group);
    }
  }

  const summary = { repeatedAnswers: repeated.length, topics: 0, saved: 0, removed: 0 };
  const before = await TopicMastery.countDocuments();
  for (const { student, course, topicIds } of groups.values()) {
    summary.topics += topicIds.size;
    if (dryRun) continue;
    const records = await refreshTopicMasteryForTopics({
      studentId: student,
      courseId: course,
      topicIds: [...topicIds],
    });
    summary.saved += records.length;
  }
  if (!dryRun) summary.removed = Math.max(0, before - (await TopicMastery.countDocuments()));
  return summary;
};
