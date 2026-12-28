// SPDX-License-Identifier: MIT
/**
 * Recommends materials on a student's weakest topics. Every endpoint uses rankMaterials().
 *
 *   contribution of a topic = (1 - mastery) * confidence of the material's tag
 *   score of a material     = 1 - product(1 - contribution), over the chosen topics it covers
 *
 * With one matching topic the score is that contribution. Each further one raises it,
 * and it never passes 1. The answer lists the numbers that were used.
 */
import {
  LOWEST_TOPICS_AFTER,
  RECOMMENDATION_TOPICS,
  RECOMMENDATIONS_PER_TOPIC,
  WEAK_BELOW,
} from "../config/masteryConfig.js";
import Course from "../models/courseModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import TopicTaxonomy from "../models/topicTaxonomyModel.js";
import { clamp01 } from "../utils/ktMasteryEngine.js";
import { normalizeTopicTags, toTopicSlug } from "../utils/topicTagValidation.js";

const DEFAULT_LIMIT = 5;

const round4 = (value) => Number(value.toFixed(4));
const percent = (value) => `${Math.round(value * 100)}%`;
const titleOf = (material) => material.title || material.courseTitle || "Untitled material";
const newestFirst = (a, b) =>
  new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0) ||
  String(a._id).localeCompare(String(b._id));

export const canRequesterAccessRecommendations = ({ requester, targetUserId }) => {
  if (!requester?._id || !targetUserId) return false;
  if (String(requester.role || "").toLowerCase() === "admin") return true;
  return String(requester._id) === String(targetUserId);
};

/** Topics with results that are below the limit, weakest first. */
export const selectWeakTopics = (masteryRows = [], weakBelow = WEAK_BELOW) =>
  masteryRows
    .filter((row) => row.masteryScore < weakBelow && row.stats?.attempts > 0)
    .sort(
      (a, b) =>
        a.masteryScore - b.masteryScore ||
        (b.confidence || 0) - (a.confidence || 0) ||
        a.topicId.localeCompare(b.topicId),
    );

/**
 * The topics to recommend materials for, weakest first: the weak ones, and with enough
 * results also the others, so that a student without weak topics is still helped.
 */
export const selectTopicsToRecommend = (masteryRows = []) => {
  const results = masteryRows.reduce((sum, row) => sum + (row.stats?.attempts || 0), 0);
  return selectWeakTopics(masteryRows, results >= LOWEST_TOPICS_AFTER ? Infinity : WEAK_BELOW);
};

/**
 * @param {object} input
 * @param {Array<object>} input.materials - Only tagged materials can be recommended
 * @param {Array<object>} input.chosenTopics - Mastery records, weakest first
 * @param {Map<string, string>} [input.topicNames] - Names by topic slug
 * @param {number} [input.topicLimit] - How many of the weakest topics to use
 * @param {number} [input.perTopic] - Most materials whose main topic is the same
 */
export const rankMaterials = ({
  materials = [],
  chosenTopics = [],
  topicNames = new Map(),
  limit = DEFAULT_LIMIT,
  topicLimit = RECOMMENDATION_TOPICS,
  perTopic = RECOMMENDATIONS_PER_TOPIC,
}) => {
  const chosenBySlug = new Map(
    chosenTopics.slice(0, topicLimit).map((topic) => [toTopicSlug(topic.topicId), topic]),
  );

  const candidates = [];
  for (const material of [...materials].sort(newestFirst)) {
    // A topic can be tagged more than once, with different subtopics
    const best = new Map();
    for (const tag of normalizeTopicTags(material.topicTags)) {
      const topic = chosenBySlug.get(tag.topicId);
      if (!topic || tag.confidence <= (best.get(tag.topicId)?.tagConfidence ?? 0)) continue;
      const mastery = clamp01(topic.masteryScore);
      best.set(tag.topicId, {
        topicId: topic.topicId,
        topicName: topicNames.get(tag.topicId) || topic.topicId,
        mastery: round4(mastery),
        weakness: round4(1 - mastery),
        tagConfidence: round4(tag.confidence),
        contribution: round4((1 - mastery) * tag.confidence),
        masteryConfidence: clamp01(topic.confidence),
      });
    }
    if (!best.size) continue;

    const topics = [...best.values()].sort((a, b) => b.contribution - a.contribution);
    candidates.push({
      material,
      topics,
      score: round4(1 - topics.reduce((rest, topic) => rest * (1 - topic.contribution), 1)),
    });
  }

  const usedPerTopic = new Map();
  return candidates
    .sort((a, b) => b.score - a.score)
    .filter(({ topics }) => {
      const used = usedPerTopic.get(topics[0].topicId) || 0;
      usedPerTopic.set(topics[0].topicId, used + 1);
      return used < perTopic;
    })
    .slice(0, limit)
    .map(({ material, topics, score }) => ({
      materialId: String(material._id),
      title: titleOf(material),
      type: material.type,
      score,
      topicId: topics[0].topicId,
      weaknessScore: topics[0].weakness,
      confidence: topics[0].masteryConfidence,
      matchedTopics: topics.map((topic) => topic.topicName),
      topics: topics.map(({ masteryConfidence, ...topic }) => topic),
      reasonCodes: [
        topics[0].mastery < WEAK_BELOW ? "TARGETS_WEAK_TOPIC" : "TARGETS_LOWEST_TOPIC",
        "EXPLICIT_TOPIC_TAG_MATCH",
      ],
      reason: topics
        .map(
          (t) =>
            `${t.topicName}: your mastery ${percent(t.mastery)}, tag ${percent(t.tagConfidence)} sure`,
        )
        .join("; "),
    }));
};

/** Newest materials, for a student with too few results to choose topics. */
export const newestMaterials = (materials = [], limit = DEFAULT_LIMIT) =>
  [...materials]
    .sort(newestFirst)
    .slice(0, limit)
    .map((material) => ({
      materialId: String(material._id),
      title: titleOf(material),
      type: material.type,
      score: 0,
      matchedTopics: [],
      topics: [],
    }));

/** Names of a course's topics, by slug. */
export const loadTopicNames = async (courseId) => {
  const rows = await TopicTaxonomy.find({ course: courseId, status: "active", subtopicId: "" })
    .select("topicId topicName")
    .lean();
  return new Map(rows.map((row) => [toTopicSlug(row.topicId), row.topicName]));
};

/** The topic each dismissed material was recommended for, by material. A later "restore" undoes it. */
const findDismissed = async (userId, courseId) => {
  const events = await LearningEvent.find({
    student: userId,
    course: courseId,
    materialId: { $ne: null },
    "metadata.recommendationAction": { $in: ["dismiss", "restore"] },
  })
    .sort({ eventTimestamp: 1, _id: 1 })
    .select("materialId topicId metadata.recommendationAction")
    .lean();

  const dismissed = new Map();
  for (const { materialId, topicId, metadata } of events) {
    if (metadata.recommendationAction === "dismiss") dismissed.set(String(materialId), topicId);
    else dismissed.delete(String(materialId));
  }
  return dismissed;
};

/**
 * @returns {Promise<{recommendations: Array<object>, weakTopics: Array<object>,
 *   materials: Array<object>, dismissed: Array<object>, course: object,
 *   topicNames: Map<string, string>}>}
 *   `recommendations` is empty when nothing covers a chosen topic. `materials` are those the
 *   student didn't dismiss.
 */
export const recommendForStudent = async ({ userId, courseId, ...options }) => {
  const course = await Course.findById(courseId).select("courseNo courseTitle").lean();
  if (!course?.courseNo) throw Object.assign(new Error("Course not found"), { status: 404 });

  const [masteryRows, allMaterials, topicNames, dismissedTopics] = await Promise.all([
    TopicMastery.find({ student: userId, course: courseId }).lean(),
    Material.find({ courseNo: course.courseNo })
      .select("title courseTitle type topicTags updatedAt createdAt")
      .lean(),
    loadTopicNames(courseId),
    findDismissed(userId, courseId),
  ]);
  const materials = allMaterials.filter(({ _id }) => !dismissedTopics.has(String(_id)));
  const chosenTopics = selectTopicsToRecommend(masteryRows);
  return {
    recommendations: rankMaterials({ materials, chosenTopics, topicNames, ...options }),
    weakTopics: selectWeakTopics(masteryRows),
    materials,
    dismissed: allMaterials
      .filter(({ _id }) => dismissedTopics.has(String(_id)))
      .map((material) => ({
        materialId: String(material._id),
        title: titleOf(material),
        type: material.type,
        topicId: dismissedTopics.get(String(material._id)),
      })),
    course,
    topicNames,
  };
};
