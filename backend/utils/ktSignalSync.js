// SPDX-License-Identifier: MIT
import TopicMastery from "../models/topicMasteryModel.js";
import { predictTopicMastery } from "../services/ktModelService.js";
import { clamp01 } from "./ktMasteryEngine.js";
import { isUnknownTopic } from "./topicTagValidation.js";

/** The fields of a stored mastery record. */
export const toMasteryRecord = ({ student, course, topicId, prediction }) => ({
  student,
  course,
  topicId,
  masteryScore: clamp01(prediction.masteryScore),
  weaknessScore: clamp01(1 - prediction.masteryScore),
  confidence: clamp01(prediction.confidence),
  modelVersion: prediction.modelVersion,
  sourceModelType: prediction.sourceModelType,
  lastPredictionAt: new Date(),
  stats: prediction.stats,
  explanation: prediction.explanation,
});

/**
 * Calculate mastery again from a student's results. It doesn't depend on the stored
 * score, so it can be repeated. A topic without results has no record.
 */
export const refreshTopicMasteryForTopics = async ({ studentId, courseId, topicIds = [] }) => {
  const uniqueTopicIds = [
    ...new Set(topicIds.map((topicId) => String(topicId || "").trim()).filter(Boolean)),
  ];
  const refreshed = [];

  for (const topicId of uniqueTopicIds) {
    const key = { student: studentId, course: courseId, topicId };
    const prediction = isUnknownTopic(topicId)
      ? null
      : await predictTopicMastery({ studentId, courseId, topicId });
    if (!prediction) {
      await TopicMastery.deleteOne(key);
      continue;
    }
    refreshed.push(
      await TopicMastery.findOneAndUpdate(
        key,
        { $set: toMasteryRecord({ ...key, prediction }) },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean(),
    );
  }

  return refreshed;
};
