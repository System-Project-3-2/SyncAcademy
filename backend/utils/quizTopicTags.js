// SPDX-License-Identifier: MIT
import { normalizeTopicTags } from "./topicTagValidation.js";

/** A question's topic tags in their stored form. It stays without tags if it has none. */
export const sanitizeQuestionTopicTags = (question, userId) =>
  normalizeTopicTags(question.topicTags || []).map((tag) => ({
    ...tag,
    taggedBy: tag.taggedBy || userId,
  }));
