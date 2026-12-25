// SPDX-License-Identifier: MIT
import LearningEvent from "../models/learningEventModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import Material from "../models/materialModel.js";
import Course from "../models/courseModel.js";
import mongoose from "mongoose";
import { buildFeatureRows, summarizeFeatureRows } from "../utils/ktFeaturePipeline.js";
import {
  deriveWeaknessReasonCodes,
  buildMaterialRecommendation,
  rankTopRecommendations,
} from "../utils/ktMasteryEngine.js";
import {
  buildTabularGlobalExplanation,
  buildTabularLocalExplanation,
  buildSequenceContributionTrace,
  summarizeRecommendationDrivers,
  buildTopActionSummary,
} from "../utils/ktExplainability.js";
import {
  getTopicBasedRecommendations,
  canRequesterAccessRecommendations,
} from "../services/recommendationService.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";
import { canAccessCourse } from "../utils/courseAccess.js";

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

const buildRecommendationsForCourse = ({
  materials,
  weakTopics,
  topicLimit = 3,
  perTopic = 3,
  topN = 3,
}) => {
  const seenMaterialIds = new Set();
  const recommendations = [];

  for (const topic of weakTopics.slice(0, topicLimit)) {
    const ranked = materials
      .map((m) =>
        buildMaterialRecommendation({
          material: m,
          topic,
          seenMaterialIds,
        }),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, perTopic)
      .map((item) => {
        seenMaterialIds.add(String(item.materialId));
        return item;
      });

    recommendations.push(...ranked);
  }

  return rankTopRecommendations({
    candidates: recommendations,
    topN,
  });
};

/** Topics this student has events for in the course. */
const findObservedTopics = (studentId, courseId) =>
  LearningEvent.distinct("topicId", {
    student: studentId,
    course: courseId,
    topicId: { $nin: [null, ""] },
  });

/** Score topics that have events but no mastery record yet. */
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
    res.json(record);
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

    const withReasons = items.map((item) => ({
      ...item,
      reasonCodes: deriveWeaknessReasonCodes({
        masteryScore: item.masteryScore,
        confidence: item.confidence,
        stats: item.stats || {},
      }),
    }));

    res.json(withReasons);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyWeakTopics = async (req, res) => {
  try {
    const { courseId } = req.params;
    const limit = Math.max(1, Math.min(Number(req.query.limit || 5), 20));

    const items = await TopicMastery.find({
      student: req.user._id,
      course: courseId,
    })
      .sort({ weaknessScore: -1, confidence: -1 })
      .limit(limit)
      .lean();

    const enriched = enrichWeakTopics(items);

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyMaterialRecommendations = async (req, res) => {
  try {
    const { courseId } = req.params;
    const topicLimit = Math.max(1, Math.min(Number(req.query.topicLimit || 3), 10));
    const perTopic = Math.max(1, Math.min(Number(req.query.perTopic || 3), 5));
    const topN = Math.max(1, Math.min(Number(req.query.topN || 3), 10));
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.max(1, Math.min(Number(req.query.limit || topN), 20));

    const syncSummary = await ensureMasteryFromObservedEvents({
      studentId: req.user._id,
      courseId,
    });

    const weakTopics = await TopicMastery.find({
      student: req.user._id,
      course: courseId,
    })
      .sort({ weaknessScore: -1, confidence: -1 })
      .limit(topicLimit)
      .lean();

    const course = await Course.findById(courseId).select("courseNo").lean();
    if (!course?.courseNo) {
      return res.status(404).json({ message: "Course not found" });
    }

    const materials = await Material.find({ courseNo: course.courseNo })
      .select("title type fileUrl textContent courseNo courseTitle topicTags")
      .lean();

    if (!weakTopics.length) {
      return res.json({
        weakTopics: [],
        recommendations: [],
        message:
          "No mastery records found yet. Complete a quiz or submit an assignment with topic tags to generate recommendations.",
        signalSummary: {
          topicsDiscovered: syncSummary.topicsDiscovered,
          masteryUpdated: syncSummary.masteryUpdated,
          materialsAvailable: materials.length,
        },
      });
    }

    const topRecommendations = buildRecommendationsForCourse({
      materials,
      weakTopics,
      topicLimit,
      perTopic,
      topN,
    });

    const weakTopicsWithReasons = enrichWeakTopics(weakTopics);
    const pagedRecommendations = paginateItems(topRecommendations, page, limit);

    res.json({
      weakTopics: weakTopicsWithReasons,
      recommendations: pagedRecommendations.data,
      pagination: pagedRecommendations.pagination,
      metadata: {
        topN,
        topicLimit,
        perTopic,
      },
      signalSummary: {
        topicsDiscovered: syncSummary.topicsDiscovered,
        masteryUpdated: syncSummary.masteryUpdated,
        materialsAvailable: materials.length,
        weakTopicsConsidered: weakTopics.length,
        recommendationsBuilt: pagedRecommendations.data.length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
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

    const payload = await getTopicBasedRecommendations({
      userId,
      courseId,
      limit,
    });

    // Strict response contract for compatibility endpoint.
    res.json({
      recommendations: payload.recommendations,
      weakTopics: payload.weakTopics,
    });
  } catch (error) {
    const status = Number(error?.status || 500);
    res.status(status).json({ message: error.message });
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
    const weakLimit = Math.max(1, Math.min(Number(req.query.weakLimit || 5), 20));
    const recommendationTopN = Math.max(1, Math.min(Number(req.query.topN || 3), 20));
    const recommendationPage = Math.max(1, Number(req.query.page || 1));
    const recommendationLimit = Math.max(
      1,
      Math.min(Number(req.query.limit || recommendationTopN), 20),
    );
    const perTopic = Math.max(1, Math.min(Number(req.query.perTopic || 3), 5));

    const [course, allTopics] = await Promise.all([
      Course.findById(courseId).select("courseNo courseTitle").lean(),
      TopicMastery.find({ student: req.user._id, course: courseId })
        .sort({ weaknessScore: -1, confidence: -1 })
        .lean(),
    ]);

    if (!course?.courseNo) {
      return res.status(404).json({ message: "Course not found" });
    }

    const syncSummary = await ensureMasteryFromObservedEvents({
      studentId: req.user._id,
      courseId,
    });

    const refreshedTopics =
      syncSummary.masteryUpdated > 0
        ? await TopicMastery.find({ student: req.user._id, course: courseId })
            .sort({ weaknessScore: -1, confidence: -1 })
            .lean()
        : allTopics;

    const weakTopics = enrichWeakTopics(refreshedTopics.slice(0, weakLimit));

    const materials = await Material.find({ courseNo: course.courseNo })
      .select("title type fileUrl textContent courseNo courseTitle topicTags")
      .lean();

    const allRecommendations = buildRecommendationsForCourse({
      materials,
      weakTopics,
      topicLimit: weakLimit,
      perTopic,
      topN: recommendationTopN,
    });
    const pagedRecommendations = paginateItems(
      allRecommendations,
      recommendationPage,
      recommendationLimit,
    );

    const avgMastery = refreshedTopics.length
      ? refreshedTopics.reduce((acc, row) => acc + Number(row.masteryScore || 0), 0) /
        refreshedTopics.length
      : 0;
    const avgConfidence = refreshedTopics.length
      ? refreshedTopics.reduce((acc, row) => acc + Number(row.confidence || 0), 0) /
        refreshedTopics.length
      : 0;

    const payload = {
      course: {
        courseId,
        courseNo: course.courseNo,
        courseTitle: course.courseTitle,
      },
      generatedAt: new Date().toISOString(),
      masterySummary: {
        totalTopics: refreshedTopics.length,
        overallMastery: Number(avgMastery.toFixed(4)),
        overallWeakness: Number((1 - avgMastery).toFixed(4)),
        averageConfidence: Number(avgConfidence.toFixed(4)),
        highRiskTopics: refreshedTopics.filter((row) => Number(row.weaknessScore || 0) >= 0.65)
          .length,
      },
      confidenceBands: buildConfidenceBands(refreshedTopics),
      signalSummary: {
        topicsDiscovered: syncSummary.topicsDiscovered,
        masteryUpdated: syncSummary.masteryUpdated,
        totalSignals: syncSummary.topicsDiscovered,
      },
      weakTopics: {
        items: weakTopics,
        pagination: {
          page: 1,
          limit: weakLimit,
          total: refreshedTopics.length,
          pages: Math.max(1, Math.ceil(refreshedTopics.length / weakLimit)),
        },
      },
      recommendations: {
        items: pagedRecommendations.data,
        pagination: pagedRecommendations.pagination,
      },
      explanationDetails: {
        weakTopicReasonCodes: weakTopics.map((item) => ({
          topicId: item.topicId,
          reasonCodes: item.reasonCodes || [],
        })),
      },
    };

    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyExplainabilityByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const weakLimit = Math.max(1, Math.min(Number(req.query.weakLimit || 5), 20));
    const recommendationTopN = Math.max(1, Math.min(Number(req.query.topN || 3), 20));
    const perTopic = Math.max(1, Math.min(Number(req.query.perTopic || 3), 5));
    const traceLimit = Math.max(4, Math.min(Number(req.query.traceLimit || 12), 40));

    const [course, masteryRows] = await Promise.all([
      Course.findById(courseId).select("courseNo courseTitle").lean(),
      TopicMastery.find({ student: req.user._id, course: courseId })
        .sort({ weaknessScore: -1, confidence: -1 })
        .lean(),
    ]);

    if (!course?.courseNo) {
      return res.status(404).json({ message: "Course not found" });
    }

    const weakTopics = enrichWeakTopics(masteryRows.slice(0, weakLimit));
    const materials = await Material.find({ courseNo: course.courseNo })
      .select("title type fileUrl textContent courseNo courseTitle topicTags")
      .lean();

    const recommendations = buildRecommendationsForCourse({
      materials,
      weakTopics,
      topicLimit: weakLimit,
      perTopic,
      topN: recommendationTopN,
    });

    const recentEvents = await LearningEvent.find({
      student: req.user._id,
      course: courseId,
      eventType: { $in: ["question_attempt", "assignment_attempt"] },
    })
      .sort({ eventTimestamp: -1 })
      .limit(200)
      .lean();

    const chronologicalEvents = [...recentEvents].reverse();
    const sequenceTraces = weakTopics.slice(0, 3).map((topic) =>
      buildSequenceContributionTrace({
        events: chronologicalEvents,
        topicId: topic.topicId,
        limit: traceLimit,
      }),
    );

    const localTabular = weakTopics.map((row) => buildTabularLocalExplanation(row));
    const globalTabular = buildTabularGlobalExplanation(masteryRows);
    const recommendationExplanations = summarizeRecommendationDrivers(recommendations, weakTopics);
    const topActions = buildTopActionSummary(sequenceTraces);

    res.json({
      course: {
        courseId,
        courseNo: course.courseNo,
        courseTitle: course.courseTitle,
      },
      generatedAt: new Date().toISOString(),
      modelHints: {
        tabular: "shap_style_proxy",
        sequence: "attention_like_recency_trace",
      },
      tabularExplainability: {
        global: globalTabular,
        local: localTabular,
      },
      sequenceExplainability: {
        traces: sequenceTraces,
      },
      recommendationExplainability: recommendationExplanations,
      topContributingActions: topActions,
      metadata: {
        weakTopicsAnalyzed: weakTopics.length,
        recommendationsAnalyzed: recommendations.length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
