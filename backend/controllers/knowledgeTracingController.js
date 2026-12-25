// SPDX-License-Identifier: MIT
import LearningEvent from "../models/learningEventModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import Material from "../models/materialModel.js";
import Course from "../models/courseModel.js";
import mongoose from "mongoose";
import { predictTopicMastery } from "../services/ktModelService.js";
import { buildFeatureRows, summarizeFeatureRows } from "../utils/ktFeaturePipeline.js";
import {
  applyTemporalSmoothing,
  deriveWeaknessReasonCodes,
  buildMaterialRecommendation,
  rankTopRecommendations,
  clamp01,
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
import { canAccessCourse } from "../utils/courseAccess.js";


// What a student's browser may report. Quiz and assignment results are
// recorded by the server alone, so a student can't invent their own scores.
const CLIENT_EVENT_SOURCES = {
  material_view: "material",
  material_download: "material",
  hint_used: "hint",
};
const MAX_EVENTS_PER_REQUEST = 100;
const MAX_TIME_SPENT_SEC = 24 * 60 * 60;

const shortText = (value, max = 120) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const validateClientEvent = (body) => {
  if (!body || typeof body !== "object") return "Each event must be an object";
  if (!mongoose.isValidObjectId(body.courseId)) return "A valid courseId is required";
  if (!shortText(body.topicId)) return "Missing required field: topicId";
  if (!Object.hasOwn(CLIENT_EVENT_SOURCES, String(body.eventType))) {
    return `eventType must be one of ${Object.keys(CLIENT_EVENT_SOURCES).join(", ")}`;
  }
  if (body.materialId && !mongoose.isValidObjectId(body.materialId)) {
    return "materialId must be a valid ID";
  }
  const timeSpent = Number(body.timeSpentSec ?? 0);
  if (!(timeSpent >= 0 && timeSpent <= MAX_TIME_SPENT_SEC)) return "timeSpentSec is out of range";
  return null;
};

const toClientEventDoc = (body, studentId) => ({
  student: studentId,
  course: body.courseId,
  topicId: shortText(body.topicId),
  subtopicId: shortText(body.subtopicId),
  sourceType: CLIENT_EVENT_SOURCES[body.eventType],
  eventType: body.eventType,
  timeSpentSec: Number(body.timeSpentSec ?? 0),
  hintUsed: body.eventType === "hint_used",
  materialId: body.materialId || null,
  materialType: shortText(body.materialType),
  materialTopicMatchScore: clamp01(Number(body.materialTopicMatchScore) || 0),
  metadata: {
    recommendationAction: shortText(body.metadata?.recommendationAction),
    reasonCodes: (Array.isArray(body.metadata?.reasonCodes) ? body.metadata.reasonCodes : [])
      .slice(0, 10)
      .map((code) => shortText(code)),
  },
});

/** Split events into documents to save and reasons for the ones refused. */
const checkClientEvents = async (events, user) => {
  const accepted = [];
  const rejected = [];
  const accessByCourse = new Map();

  for (const [index, event] of events.entries()) {
    const message = validateClientEvent(event);
    if (message) {
      rejected.push({ index, status: 400, message });
      continue;
    }

    const courseId = String(event.courseId);
    if (!accessByCourse.has(courseId)) {
      accessByCourse.set(courseId, await canAccessCourse(user._id, courseId, user.role));
    }
    if (!accessByCourse.get(courseId)) {
      rejected.push({ index, status: 403, message: "You do not have access to this course" });
      continue;
    }

    if (event.materialId) {
      const course = await Course.findById(courseId).select("courseNo").lean();
      const isInCourse = await Material.exists({
        _id: String(event.materialId),
        courseNo: course?.courseNo,
      });
      if (!isInCourse) {
        rejected.push({ index, status: 400, message: "That material is not part of this course" });
        continue;
      }
    }
    accepted.push(toClientEventDoc(event, user._id));
  }

  return { accepted, rejected };
};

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

const buildRecommendationsForCourse = ({ materials, weakTopics, topicLimit = 3, perTopic = 3, topN = 3 }) => {
  const seenMaterialIds = new Set();
  const recommendations = [];

  for (const topic of weakTopics.slice(0, topicLimit)) {
    const ranked = materials
      .map((m) =>
        buildMaterialRecommendation({
          material: m,
          topic,
          seenMaterialIds,
        })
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

const ensureMasteryFromObservedEvents = async ({ studentId, courseId }) => {
  const topicRows = await LearningEvent.aggregate([
    { $match: { student: studentId, course: new mongoose.Types.ObjectId(courseId), topicId: { $nin: [null, ""] } } },
    { $group: { _id: "$topicId" } },
    { $project: { _id: 0, topicId: "$_id" } },
  ]);

  if (!topicRows.length) {
    return { topicsDiscovered: 0, masteryUpdated: 0 };
  }

  const updated = [];
  for (const row of topicRows) {
    const previous = await TopicMastery.findOne({
      student: studentId,
      course: courseId,
      topicId: row.topicId,
    }).lean();

    if (previous) continue;

    const prediction = await predictTopicMastery({
      studentId,
      courseId,
      topicId: row.topicId,
    });

    const smoothing = applyTemporalSmoothing({
      previousMastery: previous?.masteryScore,
      modelProbability: prediction.masteryScore,
    });

    const masteryScore = smoothing.smoothedMastery;
    const weaknessScore = clamp01(1 - masteryScore);
    const confidence = clamp01(prediction.confidence ?? 0);
    const reasonCodes = deriveWeaknessReasonCodes({
      masteryScore,
      confidence,
      stats: prediction.stats || {},
    });

    const record = await TopicMastery.findOneAndUpdate(
      { student: studentId, course: courseId, topicId: row.topicId },
      {
        student: studentId,
        course: courseId,
        topicId: row.topicId,
        masteryScore,
        weaknessScore,
        confidence,
        modelVersion: prediction.modelVersion,
        sourceModelType: prediction.sourceModelType,
        lastPredictionAt: new Date(),
        stats: prediction.stats || {},
        explanation: {
          ...(prediction.explanation || {}),
          reasonCodes,
          smoothing: {
            previousMastery: smoothing.previousMastery,
            rawModelProbability: smoothing.rawModelProbability,
            alpha: smoothing.alpha,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    updated.push(record);
  }

  return { topicsDiscovered: topicRows.length, masteryUpdated: updated.length };
};

export const logLearningEvent = async (req, res) => {
  try {
    const { accepted, rejected } = await checkClientEvents([req.body], req.user);
    if (rejected.length) {
      return res.status(rejected[0].status).json({ message: rejected[0].message });
    }

    res.status(201).json(await LearningEvent.create(accepted[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const logLearningEventsBulk = async (req, res) => {
  try {
    const events = Array.isArray(req.body?.events) ? req.body.events : [];
    if (!events.length) {
      return res.status(400).json({ message: "events array is required" });
    }
    if (events.length > MAX_EVENTS_PER_REQUEST) {
      return res.status(400).json({ message: `Send at most ${MAX_EVENTS_PER_REQUEST} events at a time` });
    }

    const { accepted, rejected } = await checkClientEvents(events, req.user);
    const inserted = accepted.length ? await LearningEvent.insertMany(accepted) : [];

    res.status(201).json({
      insertedCount: inserted.length,
      rejectedCount: rejected.length,
      rejected: rejected.map(({ index, message }) => ({ index, message })),
      insertedIds: inserted.map((e) => e._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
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

    const previous = await TopicMastery.findOne({
      student: req.user._id,
      course: courseId,
      topicId,
    }).lean();

    const prediction = await predictTopicMastery({
      studentId: req.user._id,
      courseId,
      topicId,
    });

    const smoothing = applyTemporalSmoothing({
      previousMastery: previous?.masteryScore,
      modelProbability: prediction.masteryScore,
    });

    const finalMastery = smoothing.smoothedMastery;
    const finalWeakness = clamp01(1 - finalMastery);
    const confidence = clamp01(prediction.confidence ?? 0);
    const reasonCodes = deriveWeaknessReasonCodes({
      masteryScore: finalMastery,
      confidence,
      stats: prediction.stats || {},
    });

    const explanation = {
      ...(prediction.explanation || {}),
      reasonCodes,
      smoothing: {
        previousMastery: smoothing.previousMastery,
        rawModelProbability: smoothing.rawModelProbability,
        alpha: smoothing.alpha,
      },
    };

    const upserted = await TopicMastery.findOneAndUpdate(
      { student: req.user._id, course: courseId, topicId },
      {
        student: req.user._id,
        course: courseId,
        topicId,
        masteryScore: finalMastery,
        weaknessScore: finalWeakness,
        confidence,
        modelVersion: prediction.modelVersion,
        sourceModelType: prediction.sourceModelType,
        lastPredictionAt: new Date(),
        stats: prediction.stats || {},
        explanation,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    res.json(upserted);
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
        message: "No mastery records found yet. Complete a quiz or submit an assignment with topic tags to generate recommendations.",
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
    const parsedCourseId = new mongoose.Types.ObjectId(courseId);

    const topics = await LearningEvent.aggregate([
      { $match: { student: req.user._id, course: parsedCourseId } },
      { $group: { _id: "$topicId" } },
      { $project: { _id: 0, topicId: "$_id" } },
    ]);

    const results = [];
    for (const row of topics) {
      const previous = await TopicMastery.findOne({
        student: req.user._id,
        course: courseId,
        topicId: row.topicId,
      }).lean();

      const prediction = await predictTopicMastery({
        studentId: req.user._id,
        courseId,
        topicId: row.topicId,
      });

      const smoothing = applyTemporalSmoothing({
        previousMastery: previous?.masteryScore,
        modelProbability: prediction.masteryScore,
      });

      const finalMastery = smoothing.smoothedMastery;
      const finalWeakness = clamp01(1 - finalMastery);
      const confidence = clamp01(prediction.confidence ?? 0);
      const reasonCodes = deriveWeaknessReasonCodes({
        masteryScore: finalMastery,
        confidence,
        stats: prediction.stats || {},
      });

      const explanation = {
        ...(prediction.explanation || {}),
        reasonCodes,
        smoothing: {
          previousMastery: smoothing.previousMastery,
          rawModelProbability: smoothing.rawModelProbability,
          alpha: smoothing.alpha,
        },
      };

      const record = await TopicMastery.findOneAndUpdate(
        { student: req.user._id, course: courseId, topicId: row.topicId },
        {
          student: req.user._id,
          course: courseId,
          topicId: row.topicId,
          masteryScore: finalMastery,
          weaknessScore: finalWeakness,
          confidence,
          modelVersion: prediction.modelVersion,
          sourceModelType: prediction.sourceModelType,
          lastPredictionAt: new Date(),
          stats: prediction.stats || {},
          explanation,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();

      results.push(record);
    }

    res.json({
      courseId,
      totalTopics: topics.length,
      updated: results.length,
      items: results,
    });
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
    const recommendationLimit = Math.max(1, Math.min(Number(req.query.limit || recommendationTopN), 20));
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

    const refreshedTopics = syncSummary.masteryUpdated > 0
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
    const pagedRecommendations = paginateItems(allRecommendations, recommendationPage, recommendationLimit);

    const avgMastery = refreshedTopics.length
      ? refreshedTopics.reduce((acc, row) => acc + Number(row.masteryScore || 0), 0) / refreshedTopics.length
      : 0;
    const avgConfidence = refreshedTopics.length
      ? refreshedTopics.reduce((acc, row) => acc + Number(row.confidence || 0), 0) / refreshedTopics.length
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
        highRiskTopics: refreshedTopics.filter((row) => Number(row.weaknessScore || 0) >= 0.65).length,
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
      })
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
