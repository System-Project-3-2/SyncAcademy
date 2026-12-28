// SPDX-License-Identifier: MIT
import mongoose from "mongoose";
import {
  MASTERY,
  RECOMMENDATION_TOPICS,
  RECOMMENDATIONS_PER_TOPIC,
} from "../config/masteryConfig.js";
import LearningEvent from "../models/learningEventModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import { buildFeatureRows, summarizeFeatureRows } from "../utils/ktFeaturePipeline.js";
import { deriveWeaknessReasonCodes, RESULT_EVENTS } from "../utils/ktMasteryEngine.js";
import {
  explainMastery,
  summarizeActions,
  summarizeRecommendationDrivers,
} from "../utils/ktExplainability.js";
import {
  canRequesterAccessRecommendations,
  newestMaterials,
  recommendForStudent,
  selectWeakTopics,
} from "../services/recommendationService.js";
import { findResults } from "../services/ktModelService.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";
import { canAccessCourse } from "../utils/courseAccess.js";
import { toTopicSlug } from "../utils/topicTagValidation.js";

const paginateItems = (items, page = 1, limit = 10) => {
  const safePage = Math.max(1, Number(page || 1));
  const safeLimit = Math.max(1, Math.min(Number(limit || 10), 100));
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / safeLimit));
  const start = (safePage - 1) * safeLimit;
  const data = items.slice(start, start + safeLimit);

  return {
    data,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages,
    },
  };
};

const buildConfidenceBands = (items) => {
  const high = [];
  const medium = [];
  const low = [];

  items.forEach((item) => {
    const value = Number(item.confidence || 0);
    if (value >= 0.75) high.push(item.topicId);
    else if (value >= 0.5) medium.push(item.topicId);
    else low.push(item.topicId);
  });

  return { high, medium, low };
};

const enrichWeakTopics = (items) =>
  items.map((item) => ({
    ...item,
    reasonCodes: deriveWeaknessReasonCodes({
      masteryScore: item.masteryScore,
      confidence: item.confidence,
      stats: item.stats || {},
    }),
  }));

/** A whole number from the query string, kept within limits. */
const readNumber = (value, fallback, max, min = 1) =>
  Math.max(min, Math.min(Math.trunc(Number(value)) || fallback, max));

const sendFailure = (res, error) =>
  res.status(Number(error?.status || 500)).json({ message: error.message });

const average = (rows, field) =>
  rows.length ? rows.reduce((sum, row) => sum + Number(row[field] || 0), 0) / rows.length : 0;

/** Topics this student has results for in the course. */
const findObservedTopics = (studentId, courseId) =>
  LearningEvent.distinct("topicId", {
    student: studentId,
    course: courseId,
    eventType: { $in: RESULT_EVENTS },
    topicId: { $nin: [null, ""] },
  });

/** Score topics that have results but no mastery record yet. */
const ensureMasteryFromObservedEvents = async ({ studentId, courseId }) => {
  const [observed, known] = await Promise.all([
    findObservedTopics(studentId, courseId),
    TopicMastery.distinct("topicId", { student: studentId, course: courseId }),
  ]);
  const topicIds = observed.filter((topicId) => !known.includes(topicId));
  const updated = await refreshTopicMasteryForTopics({ studentId, courseId, topicIds });
  return { topicsDiscovered: observed.length, masteryUpdated: updated.length };
};

export const getFeatureSnapshot = async (req, res) => {
  try {
    const { courseId } = req.params;
    const topicId = req.query.topicId ? String(req.query.topicId) : null;
    const limit = Math.max(10, Math.min(Number(req.query.limit || 250), 2000));

    const filter = {
      student: req.user._id,
      course: courseId,
    };
    if (topicId) filter.topicId = topicId;

    const events = await LearningEvent.find(filter)
      .sort({ eventTimestamp: -1 })
      .limit(limit)
      .lean();

    const rows = buildFeatureRows([...events].reverse());

    res.json({
      courseId,
      topicId,
      eventsConsidered: events.length,
      summary: summarizeFeatureRows(rows),
      rows,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const predictMyTopicMastery = async (req, res) => {
  try {
    const { courseId, topicId } = req.body;
    if (!courseId || !topicId) {
      return res.status(400).json({ message: "courseId and topicId are required" });
    }

    const [record] = await refreshTopicMasteryForTopics({
      studentId: req.user._id,
      courseId,
      topicIds: [topicId],
    });
    res.json(
      record || {
        topicId,
        masteryScore: MASTERY.priorMean,
        weaknessScore: 1 - MASTERY.priorMean,
        confidence: 0,
        stats: { attempts: 0 },
        message: "No results on this topic yet",
      },
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyMasteryByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const items = await TopicMastery.find({
      student: req.user._id,
      course: courseId,
    })
      .sort({ weaknessScore: -1, topicId: 1 })
      .lean();

    res.json(enrichWeakTopics(items));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyWeakTopics = async (req, res) => {
  try {
    const { courseId } = req.params;
    const limit = readNumber(req.query.limit, 5, 20);
    const items = await TopicMastery.find({ student: req.user._id, course: courseId }).lean();
    res.json(enrichWeakTopics(selectWeakTopics(items).slice(0, limit)));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyMaterialRecommendations = async (req, res) => {
  try {
    const { courseId } = req.params;
    const topicLimit = readNumber(req.query.topicLimit, RECOMMENDATION_TOPICS, 20);
    const perTopic = readNumber(req.query.perTopic, RECOMMENDATIONS_PER_TOPIC, 5);
    const topN = readNumber(req.query.topN, 3, 10);

    const syncSummary = await ensureMasteryFromObservedEvents({
      studentId: req.user._id,
      courseId,
    });
    const { recommendations, weakTopics, materials } = await recommendForStudent({
      userId: req.user._id,
      courseId,
      limit: topN,
      topicLimit,
      perTopic,
    });
    const paged = paginateItems(
      recommendations,
      readNumber(req.query.page, 1, Infinity),
      readNumber(req.query.limit, topN, 20),
    );

    res.json({
      weakTopics: enrichWeakTopics(weakTopics.slice(0, topicLimit)),
      recommendations: paged.data,
      pagination: paged.pagination,
      ...(recommendations.length
        ? {}
        : {
            message:
              "No recommendations yet. They follow quizzes and graded assignments on topics that have materials.",
          }),
      metadata: { topN, topicLimit, perTopic },
      signalSummary: {
        ...syncSummary,
        materialsAvailable: materials.length,
        weakTopicsConsidered: Math.min(weakTopics.length, topicLimit),
        recommendationsBuilt: paged.data.length,
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

export const getRecommendationsByUserAndCourse = async (req, res) => {
  try {
    const { userId, courseId } = req.params;
    const limit = Math.max(1, Math.min(Number(req.query.limit || req.query.topN || 5), 10));

    if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: "Invalid userId or courseId" });
    }

    if (!canRequesterAccessRecommendations({ requester: req.user, targetUserId: userId })) {
      return res.status(403).json({ message: "Access denied" });
    }
    if (!(await canAccessCourse(req.user._id, courseId, req.user.role))) {
      return res.status(403).json({ message: "You do not have access to this course" });
    }

    const { recommendations, weakTopics, materials, topicNames } = await recommendForStudent({
      userId,
      courseId,
      limit,
    });
    const items = recommendations.length ? recommendations : newestMaterials(materials, limit);

    // This endpoint keeps the field names it has always had
    res.json({
      recommendations: items.map(({ materialId, title, score, matchedTopics, topics }) => ({
        materialId,
        title,
        matchScore: score,
        matchedTopics,
        topics,
      })),
      weakTopics: weakTopics.map((row) => ({
        topic: topicNames.get(toTopicSlug(row.topicId)) || row.topicId,
        accuracy: Number(row.masteryScore.toFixed(4)),
      })),
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

export const runBackfillMasteryForCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const topicIds = await findObservedTopics(req.user._id, courseId);
    const items = await refreshTopicMasteryForTopics({
      studentId: req.user._id,
      courseId,
      topicIds,
    });
    res.json({ courseId, totalTopics: topicIds.length, updated: items.length, items });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyLearningInsights = async (req, res) => {
  try {
    const { courseId } = req.params;
    const student = req.user._id;
    const weakLimit = readNumber(req.query.weakLimit, 5, 20);
    const topN = readNumber(req.query.topN, 3, 20);

    const syncSummary = await ensureMasteryFromObservedEvents({ studentId: student, courseId });
    const [{ recommendations, dismissed, weakTopics, course }, allTopics] = await Promise.all([
      recommendForStudent({
        userId: student,
        courseId,
        limit: topN,
        perTopic: readNumber(req.query.perTopic, RECOMMENDATIONS_PER_TOPIC, 5),
      }),
      TopicMastery.find({ student, course: courseId }).lean(),
    ]);
    const shownTopics = enrichWeakTopics(weakTopics.slice(0, weakLimit));
    const paged = paginateItems(
      recommendations,
      readNumber(req.query.page, 1, Infinity),
      readNumber(req.query.limit, topN, 20),
    );
    const overallMastery = average(allTopics, "masteryScore");

    res.json({
      course: { courseId, courseNo: course.courseNo, courseTitle: course.courseTitle },
      generatedAt: new Date().toISOString(),
      masterySummary: {
        totalTopics: allTopics.length,
        overallMastery: Number(overallMastery.toFixed(4)),
        overallWeakness: Number((1 - overallMastery).toFixed(4)),
        averageConfidence: Number(average(allTopics, "confidence").toFixed(4)),
        highRiskTopics: allTopics.filter((row) => row.weaknessScore >= 0.65).length,
      },
      confidenceBands: buildConfidenceBands(allTopics),
      signalSummary: { ...syncSummary, totalSignals: syncSummary.topicsDiscovered },
      weakTopics: {
        items: shownTopics,
        pagination: {
          page: 1,
          limit: weakLimit,
          total: weakTopics.length,
          pages: Math.max(1, Math.ceil(weakTopics.length / weakLimit)),
        },
      },
      recommendations: { items: paged.data, pagination: paged.pagination, dismissed },
      explanationDetails: {
        weakTopicReasonCodes: shownTopics.map(({ topicId, reasonCodes }) => ({
          topicId,
          reasonCodes,
        })),
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

export const getMyExplainabilityByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const student = req.user._id;
    const topicCount = readNumber(req.query.weakLimit, 5, 20);
    const traceLimit = readNumber(req.query.traceLimit, 12, 40, 4);

    const [{ recommendations, course, topicNames }, masteryRows] = await Promise.all([
      recommendForStudent({
        userId: student,
        courseId,
        limit: readNumber(req.query.topN, 3, 20),
        perTopic: readNumber(req.query.perTopic, RECOMMENDATIONS_PER_TOPIC, 5),
      }),
      TopicMastery.find({ student, course: courseId })
        .sort({ masteryScore: 1, topicId: 1 })
        .limit(topicCount)
        .lean(),
    ]);
    const masteryExplanations = await Promise.all(
      masteryRows.map(async (row) =>
        explainMastery({
          row,
          events: await findResults({ studentId: student, courseId, topicId: row.topicId }),
          topicName: topicNames.get(toTopicSlug(row.topicId)),
          limit: traceLimit,
        }),
      ),
    );

    res.json({
      course: { courseId, courseNo: course.courseNo, courseTitle: course.courseTitle },
      generatedAt: new Date().toISOString(),
      masteryExplanations,
      recommendationExplainability: summarizeRecommendationDrivers(recommendations),
      topContributingActions: summarizeActions(masteryExplanations),
      metadata: {
        topicsAnalyzed: masteryRows.length,
        recommendationsAnalyzed: recommendations.length,
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};
