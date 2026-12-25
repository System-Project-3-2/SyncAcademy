// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { analyzeQuery } from "../services/queryAnalyzer.js";

test("the kind of question is recognised", () => {
  const kinds = {
    "What is a binary tree?": "factual",
    "How do I balance a tree?": "procedural",
    "Quick sort versus merge sort speed": "comparative",
    "Tell me why hashing works": "causal",
    "The structure of B-trees on disk": "conceptual",
    "binary tree": "ambiguous",
  };
  for (const [question, kind] of Object.entries(kinds)) {
    assert.equal(analyzeQuery(question).queryType, kind, question);
  }
});

test("simple questions are searched as they are", () => {
  const result = analyzeQuery("  What is a stack?  ");
  assert.equal(result.complexity, "simple");
  assert.deepEqual(result.expandedQueries, ["What is a stack?"]);
});

test("a comparison is also searched by each side", () => {
  const { complexity, expandedQueries } = analyzeQuery("Compare quick sort and merge sort");
  assert.equal(complexity, "moderate");
  assert.deepEqual(expandedQueries, [
    "Compare quick sort and merge sort",
    "quick sort",
    "merge sort",
  ]);
});

test("a long question with several parts is split", () => {
  const question =
    "Explain why hashing is fast, how collisions are resolved, what a load factor is and compare chaining with open addressing";
  const { complexity, expandedQueries, initialConfidence } = analyzeQuery(question);
  assert.equal(complexity, "complex");
  assert.ok(expandedQueries.length > 1);
  assert.equal(expandedQueries[0], question);
  assert.ok(initialConfidence < analyzeQuery("What is a stack?").initialConfidence);
});
