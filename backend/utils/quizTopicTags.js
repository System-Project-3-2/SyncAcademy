// SPDX-License-Identifier: MIT
import { normalizeTopicTags } from "./topicTagValidation.js";

const toTopicSlug = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);

const inferTopicIdFromQuestion = (question = {}) => {
  const questionText = String(question.questionText || "");
  const sourceChunk = String(question.sourceChunk || "");
  const candidates = [];

  const leadingBracketMatch = questionText.match(/^\s*\(([^)]+)\)/);
  if (leadingBracketMatch?.[1]) candidates.push(leadingBracketMatch[1]);

  const topicLabelMatch = questionText.match(/\btopic\s*[:-]\s*([a-zA-Z0-9 _-]{2,64})/i);
  if (topicLabelMatch?.[1]) candidates.push(topicLabelMatch[1]);

  const sourceTopicMatch = sourceChunk.match(/\btopic\s*[:-]\s*([a-zA-Z0-9 _-]{2,64})/i);
  if (sourceTopicMatch?.[1]) candidates.push(sourceTopicMatch[1]);

  for (const candidate of candidates) {
    const slug = toTopicSlug(candidate);
    if (slug) return slug;
  }

  return "unknown_topic";
};

/** A question's topic tags, or one guessed from its text when it has none. */
export const sanitizeQuestionTopicTags = (q, userId) => {
  const rawTags = normalizeTopicTags(q.topicTags || []);
  const ensured = rawTags.length
    ? rawTags
    : [
        {
          topicId: inferTopicIdFromQuestion(q),
          subtopicId: "",
          confidence: 0.6,
          source: "auto",
          taggedBy: userId,
          taggedAt: new Date(),
        },
      ];

  return ensured.map((tag) => ({
    ...tag,
    taggedBy: tag.taggedBy || userId,
    taggedAt: tag.taggedAt || new Date(),
  }));
};
