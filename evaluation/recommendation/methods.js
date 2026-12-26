// SPDX-License-Identifier: MIT
/**
 * The compared ways to recommend. Each gets what the application knows about a student
 * and returns material IDs, best first. None of them gets the truth.
 */
import {
  newestMaterials,
  rankMaterials,
  selectWeakTopics,
} from "../../backend/services/recommendationService.js";
import { createRandom } from "../../backend/synthetic/random.js";
import { scoreTopic } from "../../backend/utils/ktMasteryEngine.js";

export const LIST_LENGTH = 5; // as in the application

const ids = (items) => items.map(({ materialId }) => materialId);

const byTopic = (events) => {
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.topicId)) groups.set(event.topicId, []);
    groups.get(event.topicId).push(event);
  }
  return groups;
};

/** Mastery records as the application stores them. */
const masteryRows = (events, parameters) =>
  [...byTopic(events)].map(([topicId, results]) => {
    const { mastery, confidence, stats } = scoreTopic(results, parameters);
    return { topicId, masteryScore: mastery, confidence, stats };
  });

const accuracyRows = (events) =>
  [...byTopic(events)].map(([topicId, results]) => ({
    topicId,
    masteryScore: results.reduce((sum, r) => sum + r.normalizedScore, 0) / results.length,
    stats: { attempts: results.length },
  }));

/** What the student sees: materials on weak topics, or the newest ones if there are none. */
const recommend = (rows, materials, weakBelow) => {
  const found = rankMaterials({
    materials,
    weakTopics: selectWeakTopics(rows, weakBelow),
    limit: LIST_LENGTH,
  });
  return ids(found.length > 0 ? found : newestMaterials(materials, LIST_LENGTH));
};

const EVERY_TOPIC = Infinity;

/** Materials with the highest value first, in a random order when the values are equal. */
const rankBy = (materials, valueOf, id) =>
  createRandom(`${id}/ties`)
    .shuffle(materials)
    .map((material) => ({ id: material._id, value: valueOf(material) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, LIST_LENGTH)
    .map((entry) => entry.id);

export const METHODS = {
  random: {
    label: "Random",
    rank: ({ id, materials }) => rankBy(materials, () => 0, id),
  },
  newest: {
    label: "Most recent",
    rank: ({ materials }) => ids(newestMaterials(materials, LIST_LENGTH)),
  },
  popular: {
    label: "Most popular",
    rank: ({ id, materials, popularity }) =>
      rankBy(materials, ({ _id }) => popularity.get(_id) || 0, id),
  },
  tags: {
    label: "Tags only",
    rank: ({ id, materials, events }) => {
      const topics = byTopic(events);
      return rankBy(
        materials,
        ({ topicTags }) => (topicTags[0] && topics.get(topicTags[0].topicId)?.length) || 0,
        id,
      );
    },
  },
  accuracy: {
    label: "Plain average",
    rank: ({ materials, events }) => recommend(accuracyRows(events), materials),
  },
  ours: {
    label: "SyncAcademy",
    rank: ({ materials, events }, parameters) =>
      recommend(masteryRows(events, parameters), materials),
  },
  accuracyAll: {
    label: "Plain average, no weakness limit",
    rank: ({ materials, events }) => recommend(accuracyRows(events), materials, EVERY_TOPIC),
  },
  oursAll: {
    label: "SyncAcademy, no weakness limit",
    rank: ({ materials, events }, parameters) =>
      recommend(masteryRows(events, parameters), materials, EVERY_TOPIC),
  },
};
