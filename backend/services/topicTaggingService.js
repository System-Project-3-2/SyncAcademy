// SPDX-License-Identifier: MIT
/**
 * Suggests topics for materials and quiz questions.
 *
 * A topic is suggested when its name or an alias appears in the text. Suggestions have
 * the source "auto" until a teacher confirms or changes them. Nothing is suggested when
 * no topic fits, so that the teacher is asked instead.
 *
 * When no topic is named, the topic closest in meaning is suggested, if it is clearly
 * closer than the others. TOPIC_TAG_USE_EMBEDDINGS=false turns this off. Meanings are less
 * certain than names, so callers whose result no teacher sees ask for `namesOnly`.
 * docs/ANALYTICS.md has the measurements; `npm run topic-tags:evaluate` repeats them.
 */
import TopicAlias from "../models/topicAliasModel.js";
import TopicTaxonomy from "../models/topicTaxonomyModel.js";
import { embedText } from "./embeddingServices.js";
import { cosineSimilarity } from "../utils/cosineSimilarity.js";
import { normalizeTopicTags, toTopicSlug } from "../utils/topicTagValidation.js";

const NAME_CONFIDENCE = 0.7;
const ALIAS_CONFIDENCE = 0.8;
// A long text mentions topics it isn't about. Those named far less often are left out.
const MIN_SHARE_OF_MENTIONS = 0.25;

// How much closer the nearest topic must be than the second to be suggested. A wrong topic
// is worse than none, because the teacher is asked when there is none.
const MIN_MEANING_LEAD = 0.05;
const MEANING_CONFIDENCE = 0.6;
const MAX_EMBEDDED_CHARACTERS = 1800; // about as much as the embedding model reads

const normalizeText = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "Trees" and "tree" are the same name. */
const singular = (name) => name.replace(/(?<=[^s]{3})s$/, "");

/** The names in "Stacks and Queues": the whole, and each part. */
const namesIn = (topicName) => [topicName, ...String(topicName).split(/\band\b|[,/&]/i)];

const namedAs = (names) =>
  names.filter(Boolean).map((name) => ({ name, confidence: NAME_CONFIDENCE }));

/** A topic in the form that the functions below use. */
export const toTopic = ({ topicId, topicName, description = "" }) => ({
  topicId: toTopicSlug(topicId),
  topicName,
  description,
  names: namedAs([...namesIn(topicName), topicId]),
});

/** The topics of a course, with their aliases. */
export const loadTopics = async (courseId) => {
  const [rows, aliases] = await Promise.all([
    TopicTaxonomy.find({ course: courseId, status: "active" }).lean(),
    TopicAlias.find({ $or: [{ course: null }, { course: courseId }] }).lean(),
  ]);

  const topics = new Map();
  for (const row of rows) {
    const topicId = toTopicSlug(row.topicId);
    if (!topics.has(topicId)) topics.set(topicId, toTopic(row));
    topics.get(topicId).names.push(...namedAs([row.subtopicName]));
  }
  for (const row of aliases) {
    topics
      .get(toTopicSlug(row.topicId))
      ?.names.push({ name: row.alias, confidence: row.confidence ?? ALIAS_CONFIDENCE });
  }
  return [...topics.values()];
};

/** Topics named in a text, best first. A longer name wins over a shorter one inside it. */
export const matchTopics = (text, topics, limit = 5) => {
  const byName = new Map();
  for (const { topicId, names } of topics) {
    for (const { name, confidence } of names) {
      const key = singular(normalizeText(name));
      if (key.length < 2) continue;
      byName.set(key, [...(byName.get(key) || []), { topicId, confidence }]);
    }
  }

  let rest = normalizeText(text);
  const found = new Map();
  for (const name of [...byName.keys()].sort((a, b) => b.length - a.length)) {
    let mentions = 0;
    rest = rest.replace(new RegExp(`\\b${name}(?:e?s)?\\b`, "g"), () => {
      mentions += 1;
      return "|";
    });
    if (!mentions) continue;
    for (const { topicId, confidence } of byName.get(name)) {
      const known = found.get(topicId) || { mentions: 0, confidence: 0 };
      found.set(topicId, {
        mentions: known.mentions + mentions,
        confidence: Math.max(known.confidence, confidence),
      });
    }
  }

  const most = Math.max(0, ...[...found.values()].map((match) => match.mentions));
  return [...found]
    .filter(([, { mentions }]) => mentions >= most * MIN_SHARE_OF_MENTIONS)
    .map(([topicId, { mentions, confidence }]) => ({
      topicId,
      mentions,
      score: Number(Math.min(0.98, confidence + Math.min(0.2, mentions * 0.05)).toFixed(4)),
    }))
    .sort(
      (a, b) => b.mentions - a.mentions || b.score - a.score || a.topicId.localeCompare(b.topicId),
    )
    .slice(0, limit);
};

/**
 * The topics ordered by how close their meaning is to the text.
 * @returns {Promise<Array<{topicId: string, similarity: number}>>}
 */
export const compareMeanings = async (text, topics) => {
  const vector = await embedText(String(text).slice(0, MAX_EMBEDDED_CHARACTERS));
  const compared = [];
  for (const topic of topics) {
    topic.vector ??= await embedText(
      [topic.topicName, topic.description].filter(Boolean).join(". "),
    );
    compared.push({
      topicId: topic.topicId,
      similarity: cosineSimilarity(vector, topic.vector),
    });
  }
  return compared.sort((a, b) => b.similarity - a.similarity);
};

const suggestByMeaning = async (text, topics) => {
  if (process.env.TOPIC_TAG_USE_EMBEDDINGS?.trim().toLowerCase() === "false") return [];
  if (topics.length < 2) return [];
  if (!normalizeText(text)) return [];
  try {
    const [first, second] = await compareMeanings(text, topics);
    if (first.similarity - second.similarity < MIN_MEANING_LEAD) return [];
    return [{ topicId: first.topicId, mentions: 0, score: MEANING_CONFIDENCE }];
  } catch (error) {
    console.warn("[Topics] Meanings could not be compared:", error.message);
    return [];
  }
};

const toTag = (topicId, confidence, taggedBy) => ({
  topicId,
  subtopicId: "",
  confidence,
  source: "auto",
  taggedBy,
  taggedAt: new Date(),
});

/**
 * @param {boolean} [options.namesOnly] - for results that no teacher checks
 * @returns {Promise<{tags: Array<object>, ambiguous: boolean, candidates: Array<object>}>}
 */
export const inferTopicTagsFromText = async ({
  text,
  courseId,
  limit = 5,
  taggedBy = null,
  topics,
  namesOnly = false,
}) => {
  const known = topics || (await loadTopics(courseId));
  let candidates = matchTopics(text, known, limit);
  if (!candidates.length && !namesOnly) candidates = await suggestByMeaning(text, known);
  return {
    tags: candidates.map(({ topicId, score }) => toTag(topicId, score, taggedBy)),
    ambiguous: candidates.length >= 2 && candidates[0].mentions === candidates[1].mentions,
    candidates,
  };
};

/**
 * Tags for a question made from a material. It inherits the topics of the material. If
 * there are several, only those that the question or its source text names, or else the
 * strongest one, because one answer shouldn't count for every topic of a long material.
 */
export const inheritTopicTags = async ({
  question,
  materialTags,
  topics,
  taggedBy = null,
  namesOnly = false,
}) => {
  const texts = [
    [question.questionText, question.explanation].filter(Boolean).join("\n"),
    question.sourceText || question.sourceChunk || "",
  ];
  const inherited = normalizeTopicTags(materialTags);
  if (!inherited.length) {
    for (const text of texts) {
      const [best] = matchTopics(text, topics);
      if (best) return [toTag(best.topicId, best.score, taggedBy)];
    }
    if (namesOnly) return [];
    const [nearest] = await suggestByMeaning(texts.join("\n"), topics);
    return nearest ? [toTag(nearest.topicId, nearest.score, taggedBy)] : [];
  }

  const confidenceOf = new Map(inherited.map((tag) => [tag.topicId, tag.confidence]));
  if (confidenceOf.size > 1) {
    for (const text of texts) {
      const named = matchTopics(text, topics).filter(({ topicId }) => confidenceOf.has(topicId));
      if (named.length) {
        return named.map(({ topicId }) => toTag(topicId, confidenceOf.get(topicId), taggedBy));
      }
    }
  }
  const [strongest] = [...confidenceOf].sort((a, b) => b[1] - a[1]);
  return [toTag(...strongest, taggedBy)];
};

/** Add new suggestions, without changing what a teacher decided. */
export const mergeTopicTags = ({ existingTags = [], generatedTags = [] }) => {
  const merged = new Map(normalizeTopicTags(existingTags).map((tag) => [tag.topicId, tag]));
  for (const tag of normalizeTopicTags(generatedTags)) {
    const known = merged.get(tag.topicId);
    if (!known || (known.source !== "manual" && tag.confidence >= known.confidence)) {
      merged.set(tag.topicId, tag);
    }
  }
  return [...merged.values()];
};
