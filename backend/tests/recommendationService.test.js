// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import {
  canRequesterAccessRecommendations,
  newestMaterials,
  rankMaterials,
  selectTopicsToRecommend,
  selectWeakTopics,
} from "../services/recommendationService.js";

const topic = (topicId, masteryScore, attempts = 5) => ({
  topicId,
  masteryScore,
  confidence: 0.7,
  stats: { attempts },
});
const material = (_id, tags, fields = {}) => ({
  _id,
  title: `Material ${_id}`,
  topicTags: Object.entries(tags).map(([topicId, confidence]) => ({ topicId, confidence })),
  ...fields,
});

test("weak topics have results below the limit, weakest first", () => {
  const rows = [topic("a", 0.4), topic("b", 0.1), topic("c", 0.5), topic("d", 0.2, 0)];
  assert.deepEqual(
    selectWeakTopics(rows).map((row) => row.topicId),
    ["b", "a"],
  );
});

test("with enough results the lowest topics follow the weak ones", () => {
  const chosen = (...rows) => selectTopicsToRecommend(rows).map((row) => row.topicId);
  assert.deepEqual(chosen(topic("a", 0.9, 2), topic("b", 0.4, 1)), ["b"], "3 results");
  assert.deepEqual(chosen(topic("a", 0.9, 2), topic("b", 0.4, 2)), ["b", "a"], "4 results");
  assert.deepEqual(chosen(topic("a", 0.9, 4), topic("b", 0.6, 4)), ["b", "a"], "none is weak");
  assert.deepEqual(chosen(topic("a", 0.9, 4), topic("b", 0.5, 0)), ["a"], "b has no results");
});

test("a recommendation says whether its topic is weak", () => {
  const codes = rankMaterials({
    chosenTopics: [topic("trees", 0.2), topic("sorting", 0.8)],
    materials: [material("1", { trees: 1 }), material("2", { sorting: 1 })],
  }).map((item) => item.reasonCodes[0]);
  assert.deepEqual(codes, ["TARGETS_WEAK_TOPIC", "TARGETS_LOWEST_TOPIC"]);
});

test("the score follows the documented formula and shows its numbers", () => {
  const [first, second] = rankMaterials({
    chosenTopics: [topic("radio_waves", 0.2), topic("networks", 0.4)],
    materials: [
      material("one", { "radio-waves": 0.9 }),
      material("both", { "radio-waves": 0.9, networks: 0.5, sports: 1 }),
    ],
    topicNames: new Map([["radio-waves", "Radio Waves"]]),
  });

  // 0.8 * 0.9 = 0.72 and 0.6 * 0.5 = 0.3
  assert.deepEqual([first.materialId, first.score], ["both", 0.804]);
  assert.deepEqual([second.materialId, second.score], ["one", 0.72]);
  assert.deepEqual(first.matchedTopics, ["Radio Waves", "networks"]);
  assert.deepEqual(first.topics[0], {
    topicId: "radio_waves",
    topicName: "Radio Waves",
    mastery: 0.2,
    weakness: 0.8,
    tagConfidence: 0.9,
    contribution: 0.72,
  });
  const product = first.topics.reduce((rest, t) => rest * (1 - t.contribution), 1);
  assert.ok(Math.abs(1 - product - first.score) < 0.0001);
  assert.match(first.reason, /Radio Waves: your mastery 20%, tag 90% sure/);
});

test("only materials tagged with a chosen topic are recommended", () => {
  const recommend = (materials) =>
    rankMaterials({ materials, chosenTopics: [topic("trees", 0.2)] }).length;
  assert.equal(recommend([material("m", {}), { _id: "n", title: "trees" }]), 0);
  assert.equal(recommend([material("m", { sorting: 1 })]), 0);
  assert.equal(recommend([material("m", { trees: 0.1 })]), 1);
});

test("one topic doesn't fill the whole list", () => {
  const list = rankMaterials({
    chosenTopics: [topic("trees", 0.1), topic("sorting", 0.4)],
    materials: [
      ...["1", "2", "3", "4"].map((id) => material(id, { trees: 1 })),
      material("5", { sorting: 1 }),
    ],
    perTopic: 2,
  });
  assert.deepEqual(
    list.map((item) => item.topicId),
    ["trees", "trees", "sorting"],
  );
});

test("the newest materials can be offered instead", () => {
  const out = newestMaterials(
    [
      { _id: "m1", title: "Older", updatedAt: "2023-01-01T00:00:00.000Z" },
      { _id: "m2", title: "Newer", updatedAt: "2024-01-01T00:00:00.000Z" },
    ],
    1,
  );
  assert.deepEqual([out.length, out[0].materialId, out[0].score], [1, "m2", 0]);
});

test("recommendations are for the student and admins", () => {
  const allowed = (_id, role) =>
    canRequesterAccessRecommendations({ requester: { _id, role }, targetUserId: "user1" });
  assert.equal(allowed("user1", "student"), true);
  assert.equal(allowed("admin1", "admin"), true);
  assert.equal(allowed("user2", "student"), false);
});
