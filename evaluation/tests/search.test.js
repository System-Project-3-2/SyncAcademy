// SPDX-License-Identifier: MIT
/** The stored corpus, vectors and tasks, and the whole search report on made-up labels. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { before, test } from "node:test";
import { loadPassages } from "../lib/corpus.js";
import { splitQuestions, tune } from "../lib/evaluateSearch.js";
import { inEvaluation, loadQuestions } from "../lib/files.js";
import { searchTables } from "../lib/report.js";
import { createSearch, STRATEGY_NAMES, tuningGrid } from "../lib/search.js";
import { searchId, searchPool } from "../lib/tasks.js";

let passages;
let pool;
const questions = loadQuestions();
before(async () => {
  passages = await loadPassages();
  pool = await searchPool(passages, questions);
});

test("the question set has the planned size and split", () => {
  const count = (kind, split) =>
    questions.filter((q) => q.kind === kind && q.split === split).length;
  assert.deepEqual([count("answerable", "dev"), count("answerable", "test")], [20, 40]);
  assert.deepEqual([count("off-topic", "dev"), count("off-topic", "test")], [10, 20]);
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  assert.equal(new Set(questions.map((q) => q.text)).size, questions.length);
});

test("passages have unique IDs and stay inside their chapter", () => {
  assert.equal(new Set(passages.map((p) => p.id)).size, passages.length);
  const hashing = passages.filter((p) => p.material._id === "ch05");
  assert.ok(hashing.every((p) => p.page >= 119 && p.pageEnd <= 144));
  assert.match(hashing[0].text, /Hash Tables/);
});

test("the labelling page asks for exactly the pooled passages", () => {
  const file = fs.readFileSync(inEvaluation("labelling", "tasks", "search.js"), "utf8");
  const { groups } = JSON.parse(file.slice(file.indexOf(".search = ") + 10, file.lastIndexOf(";")));
  assert.deepEqual(
    groups.flatMap((group) => group.items.map((item) => item.id)),
    [...pool].flatMap(([q, found]) => found.map((passage) => searchId(q, passage))),
  );
});

test("the application's search finds the passage on treaps with every strategy", async () => {
  const search = createSearch("bge", passages, questions);
  for (const strategy of STRATEGY_NAMES) {
    const found = await search("What is a treap?", strategy);
    assert.ok(found.length > 0 && found.length <= 10, strategy);
    assert.ok(
      found.some((id) => id.startsWith("ch07")),
      strategy,
    );
  }
});

test("tuning uses the development questions and prefers the defaults", async () => {
  const groups = { answerable: [{ id: "q", text: "q" }], offTopic: [{ id: "x", text: "x" }] };
  const gradesOf = new Map([["q", new Map([["p", 2]])]]);
  const strict = (choice) => choice.minTopScore >= 0.55;
  const search = async (text, strategy, choice) => (text === "x" && strict(choice) ? [] : ["p"]);
  const { choice, objective } = await tune(search, "dense", groups, gradesOf);
  assert.equal(objective, 1);
  assert.deepEqual(choice, { minSimilarity: 0.4, minTopScore: 0.55 });
  const same = await tune(async () => ["p"], "fusion", groups, gradesOf);
  assert.deepEqual(same.choice, tuningGrid("fusion")[0]);
});

test("questions the annotators disagree with the author about are left out", () => {
  const all = [
    { id: "a", kind: "answerable" },
    { id: "b", kind: "answerable" },
    { id: "c", kind: "off-topic" },
    { id: "d", kind: "off-topic" },
  ];
  const gradesOf = new Map([2, 0, 1, 2].map((grade, i) => [all[i].id, new Map([["p", grade]])]));
  const { answerable, offTopic, excluded } = splitQuestions(all, gradesOf);
  assert.deepEqual(
    [answerable, offTopic, excluded].map((group) => group.map((q) => q.id)),
    [["a"], ["c"], ["b", "d"]],
  );
});

test("the search tables come out complete and with no unlabelled passage", async () => {
  // Made-up labels, never written to a file: a passage is relevant if its number is even
  const some = questions.filter((_, i) => i % 6 === 0);
  const agreed = new Map(
    some.flatMap(({ id, kind }) =>
      pool
        .get(id)
        .map((passage) => [
          searchId(id, passage),
          { grade: kind === "answerable" && Number(passage.at(-1)) % 2 === 0 ? "2" : "0" },
        ]),
    ),
  );
  const [results, comparisons, tuning] = await searchTables({
    questions: some,
    pool: new Map(some.map(({ id }) => [id, pool.get(id)])),
    agreed,
    searches: { bge: createSearch("bge", passages, questions) },
  });
  assert.equal(results.rows.length, 2 * STRATEGY_NAMES.length);
  assert.equal(tuning.rows.length, STRATEGY_NAMES.length);
  assert.equal(comparisons.rows.length, 2 * 4 * 3);
  assert.ok(results.rows.every((row) => row["Passages without a label"] === 0));
  assert.ok(results.rows.every((row) => /^0\.\d+ \[0\.\d+, [01]\.\d+\]$/.test(row["nDCG@10"])));
});
