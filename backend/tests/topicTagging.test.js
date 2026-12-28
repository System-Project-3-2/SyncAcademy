// SPDX-License-Identifier: MIT
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  inferTopicTagsFromText,
  inheritTopicTags,
  matchTopics,
  mergeTopicTags,
  toTopic,
} from "../services/topicTaggingService.js";
import { sanitizeQuestionTopicTags } from "../utils/quizTopicTags.js";

const topics = [
  { topicId: "trees", topicName: "Trees" },
  { topicId: "binary-search-trees", topicName: "Binary Search Trees" },
  { topicId: "stacks-queues", topicName: "Stacks and Queues" },
  { topicId: "sorting", topicName: "Sorting" },
].map(toTopic);

/** An embedding service that places each text of `vectors`, and counts the requests. */
const realFetch = globalThis.fetch;
const fakeEmbeddings = (vectors) => {
  const asked = [];
  process.env.EMBEDDING_PROVIDER = "ollama";
  globalThis.fetch = async (url, { body }) => {
    const { input } = JSON.parse(body);
    asked.push(input);
    return Response.json({ embeddings: [vectors[input] || [0, 0, 1]] });
  };
  return asked;
};
const reset = () => {
  globalThis.fetch = async () => {
    throw new Error("no embeddings in this test");
  };
  delete process.env.EMBEDDING_PROVIDER;
  delete process.env.TOPIC_TAG_USE_EMBEDDINGS;
};
reset();
afterEach(reset);
test.after(() => {
  globalThis.fetch = realFetch;
});

const idsIn = (text) => matchTopics(text, topics).map((match) => match.topicId);

test("topics are found by name, in singular or plural", () => {
  assert.deepEqual(idsIn("Push onto a stack."), ["stacks-queues"]);
  assert.deepEqual(idsIn("Rotate the tree"), ["trees"]);
  assert.deepEqual(idsIn("A binary search tree"), ["binary-search-trees"], "the longer name wins");
  assert.deepEqual(idsIn("A streetcar"), [], "only whole words count");
  assert.deepEqual(idsIn(""), []);
});

test("a topic named in passing isn't suggested for a long text", () => {
  assert.deepEqual(idsIn(`${"sorting ".repeat(12)} and one tree`), ["sorting"]);
});

const inherit = async (question, materialTags) =>
  (await inheritTopicTags({ question, materialTags, topics })).map((tag) => tag.topicId);
const tags = (...ids) => ids.map((topicId, i) => ({ topicId, confidence: 0.9 - i * 0.1 }));

test("a question inherits the topics of its material", async () => {
  const plain = { questionText: "What is a pivot?" };
  assert.deepEqual(await inherit(plain, tags("sorting")), ["sorting"]);
  assert.deepEqual(await inherit(plain, tags("sorting", "trees")), ["sorting"], "the strongest");
  const named = { questionText: "How high is a tree?" };
  assert.deepEqual(await inherit(named, tags("sorting", "trees")), ["trees"], "the named one");
  assert.deepEqual(
    await inherit({ ...plain, sourceText: "This tree..." }, tags("sorting", "trees")),
    ["trees"],
    "or the one its source names",
  );
});

test("without topics on the material, the text decides, and nothing is invented", async () => {
  assert.deepEqual(await inherit({ questionText: "Is sorting stable?" }, []), ["sorting"]);
  assert.deepEqual(await inherit({ questionText: "Why?" }, []), []);
});

const near = [
  { topicId: "sorting", topicName: "Sorting" },
  { topicId: "hashing", topicName: "Hashing" },
];
const suggest = async (text, options) => {
  // New topics each time, because their vectors are kept on them
  const found = await inferTopicTagsFromText({ text, topics: near.map(toTopic), ...options });
  return found.tags.map((tag) => tag.topicId);
};

test("without a name, a topic is suggested if its meaning is clearly the closest", async () => {
  const vectors = { Sorting: [1, 0], Hashing: [0, 1], pivot: [1, 0.2], unclear: [1, 0.98] };
  const asked = fakeEmbeddings(vectors);
  assert.deepEqual(await suggest("pivot"), ["sorting"]);
  assert.deepEqual(await suggest("unclear"), [], "two topics are about as close");
  asked.length = 0;
  assert.deepEqual(await suggest("hashing"), ["hashing"], "a name decides on its own");
  assert.deepEqual(await suggest("pivot", { namesOnly: true }), []);
  process.env.TOPIC_TAG_USE_EMBEDDINGS = "false";
  assert.deepEqual(await suggest("pivot"), []);
  assert.deepEqual(asked, [], "none of these needs embeddings");
});

test("nothing is suggested by meaning when embeddings don't work", async (t) => {
  t.mock.method(console, "warn", () => {});
  process.env.EMBEDDING_PROVIDER = "ollama";
  assert.deepEqual(await suggest("pivot"), []);
});

test("no unknown topic is saved", () => {
  const clean = (topicTags) => sanitizeQuestionTopicTags({ questionText: "(x) y", topicTags });
  assert.deepEqual(clean(undefined), []);
  assert.deepEqual(clean([{ topicId: "unknown_topic" }]), []);
  assert.equal(clean([{ topicId: "unknown_topic" }, { topicId: "trees" }]).length, 1);
});

test("suggestions don't replace what a teacher chose", () => {
  const merged = mergeTopicTags({
    existingTags: [{ topicId: "trees", confidence: 0.5, source: "manual" }],
    generatedTags: [
      { topicId: "trees", confidence: 0.9, source: "auto" },
      { topicId: "sorting", confidence: 0.8, source: "auto" },
    ],
  });
  assert.deepEqual(
    merged.map((tag) => [tag.topicId, tag.source]),
    [
      ["trees", "manual"],
      ["sorting", "auto"],
    ],
  );
});
