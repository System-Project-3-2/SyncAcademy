// SPDX-License-Identifier: MIT
import { MASTERY, MASTERY_VERSION } from "../config/masteryConfig.js";
import LearningEvent from "../models/learningEventModel.js";
import { clamp01, RESULT_EVENTS, scoreTopic } from "../utils/ktMasteryEngine.js";

const KT_MODEL_SERVICE_URL = process.env.KT_MODEL_SERVICE_URL || "";
const KT_MODEL_SERVICE_TIMEOUT_MS = Number(process.env.KT_MODEL_SERVICE_TIMEOUT_MS || 4000);
// Older results have almost no weight left
const MAX_RESULTS = 300;

const timeoutFetch = async (url, options = {}) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), KT_MODEL_SERVICE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timeout);
  }
};

/** Score a topic with the formula in utils/ktMasteryEngine.js. */
export const predictFromEvents = (events) => {
  const { mastery, confidence, evidence, stats } = scoreTopic(events);
  return {
    masteryScore: mastery,
    confidence,
    modelVersion: MASTERY_VERSION,
    sourceModelType: "rule",
    stats,
    explanation: { ...MASTERY, evidence: Number(evidence.toFixed(4)) },
  };
};

const mapEventsForModel = (events) =>
  events.map((e) => ({
    timestamp: e.eventTimestamp,
    topicId: e.topicId,
    sourceType: e.sourceType,
    eventType: e.eventType,
    isCorrect: e.isCorrect,
    normalizedScore: e.normalizedScore,
    difficulty: e.difficulty,
    timeSpentSec: e.timeSpentSec,
    attemptNo: e.attemptNo,
    hintUsed: e.hintUsed,
  }));

/** The results that a topic's score is calculated from, newest first. */
export const findResults = ({ studentId, courseId, topicId }) =>
  LearningEvent.find({
    student: studentId,
    course: courseId,
    topicId,
    eventType: { $in: RESULT_EVENTS },
  })
    .sort({ eventTimestamp: -1, _id: -1 })
    .limit(MAX_RESULTS)
    .lean();

/** @returns {Promise<object|null>} The prediction, or null if the student has no results yet. */
export const predictTopicMastery = async ({ studentId, courseId, topicId }) => {
  const events = await findResults({ studentId, courseId, topicId });
  const ownPrediction = predictFromEvents(events);
  if (!ownPrediction.stats.attempts) return null;
  if (!KT_MODEL_SERVICE_URL) return ownPrediction;

  try {
    const response = await timeoutFetch(`${KT_MODEL_SERVICE_URL}/predict/topic-mastery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId,
        courseId,
        topicId,
        events: mapEventsForModel(events.reverse()),
      }),
    });
    if (!response.ok) throw new Error(`Python service responded with status ${response.status}`);

    const payload = await response.json();
    return {
      masteryScore: clamp01(payload.masteryScore ?? 0.5),
      confidence: clamp01(payload.confidence ?? 0),
      modelVersion: payload.modelVersion || "python-kt-service",
      sourceModelType: payload.sourceModelType || "xgboost",
      stats: { ...ownPrediction.stats, ...payload.stats },
      explanation: payload.explanation || {},
    };
  } catch (error) {
    console.warn("[KT] Python service fallback:", error.message);
    return ownPrediction;
  }
};
