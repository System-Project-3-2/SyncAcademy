// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { test } from "node:test";
import { ndcgAt, precisionAt, recallAt, reciprocalRank } from "../lib/metrics.js";
import {
  bootstrapInterval,
  cohensKappa,
  holm,
  pairedTest,
  quantile,
  shuffled,
  wilsonInterval,
} from "../lib/statistics.js";

const near = (actual, expected, tolerance = 1e-3) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

const grades = new Map([
  ["a", 2],
  ["b", 0],
  ["c", 1],
  ["d", 1],
]);

test("ranking metrics match values worked out by hand", () => {
  const ranking = ["b", "a", "unknown", "c"];
  assert.equal(precisionAt(5, ranking, grades), 2 / 5);
  assert.equal(recallAt(10, ranking, grades), 2 / 3);
  assert.equal(recallAt(2, ranking, grades), 1 / 3);
  assert.equal(reciprocalRank(ranking, grades), 1 / 2);
  // (3/log2(3) + 1/log2(5)) / (3 + 1/log2(3) + 1/log2(4)) = 2.32347 / 4.13093
  near(ndcgAt(10, ranking, grades), 0.56246, 1e-5);
  assert.equal(ndcgAt(10, ["a", "c", "d"], grades), 1);
});

test("an empty ranking scores 0, and a question without relevant passages has no recall", () => {
  assert.equal(precisionAt(5, [], grades), 0);
  assert.equal(ndcgAt(10, [], grades), 0);
  assert.equal(reciprocalRank([], grades), 0);
  assert.equal(recallAt(10, ["b"], new Map([["b", 0]])), null);
  assert.equal(ndcgAt(10, ["b"], new Map([["b", 0]])), null);
});

test("Cohen's kappa matches worked examples", () => {
  const repeat = (pairs) => pairs.flatMap(([a, b, n]) => Array(n).fill([a, b]));
  const pairs = repeat([
    ["1", "1", 20],
    ["1", "0", 5],
    ["0", "1", 10],
    ["0", "0", 15],
  ]);
  const [a, b] = [0, 1].map((i) => pairs.map((pair) => pair[i]));
  near(cohensKappa(a, b, ["0", "1"]), 0.4); // observed 0.7, by chance 0.5
  // Mean distance 0.75; by chance 0.75 * (0.25 + 1) + 0.25 * (0.5 + 0.25) = 1.125
  near(cohensKappa(["0", "0", "0", "2"], ["0", "1", "2", "2"], ["0", "1", "2"], true), 1 / 3);
  assert.equal(cohensKappa(["1", "1"], ["1", "1"], ["0", "1"]), null);
});

test("Wilson interval matches the published value for 15 of 20", () => {
  const [low, high] = wilsonInterval(15, 20);
  near(low, 0.5313);
  near(high, 0.8881);
  assert.equal(wilsonInterval(0, 10)[0], 0);
});

test("Holm keeps the input order and never decreases with p", () => {
  const adjusted = holm([0.04, 0.01, 0.03]);
  [0.06, 0.03, 0.06].forEach((value, i) => near(adjusted[i], value, 1e-12));
});

test("the paired test finds a steady difference and ignores none", () => {
  const base = Array.from({ length: 20 }, (_, i) => i / 40);
  assert.ok(
    pairedTest(
      base.map((v) => v + 0.1),
      base,
    ) < 0.001,
  );
  assert.equal(pairedTest(base, base), 1);
  // Only 2 of the 8 sign patterns are as large, so p is about 0.25
  near(pairedTest([1, 1, 1], [0, 0, 0]), 0.25, 0.02);
});

test("the bootstrap interval is repeatable and surrounds the mean", () => {
  const values = Array.from({ length: 40 }, (_, i) => i % 2);
  const [low, high] = bootstrapInterval(values);
  assert.deepEqual(bootstrapInterval(values), [low, high]);
  near(low, 0.35, 0.03); // 0.5 - 1.96 * 0.5 / sqrt(40)
  near(high, 0.65, 0.03);
});

test("quantiles interpolate and a shuffle keeps every item", () => {
  assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
  const items = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(shuffled(items), shuffled(items));
  assert.deepEqual(shuffled(items).sort(), items);
});
