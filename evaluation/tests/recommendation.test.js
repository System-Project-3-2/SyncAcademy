// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCases } from "../recommendation/cases.js";
import { drawLineChart } from "../recommendation/chart.js";
import { CONDITIONS, MAIN, SAME_AS_MAIN } from "../recommendation/conditions.js";
import { LIST_LENGTH, METHODS } from "../recommendation/methods.js";
import { METRICS, scoreSeed } from "../recommendation/score.js";

const SMALL = { seed: "test", students: 20 };
const event = (topicId, normalizedScore, day) => ({
  topicId,
  normalizedScore,
  eventType: "question_attempt",
  isCorrect: normalizedScore === 1,
  eventTimestamp: new Date(day * 1000),
});
const material = (_id, topicId, day = 0) => ({
  _id,
  topicId,
  createdAt: new Date(day * 1000),
  topicTags: [{ topicId, source: "manual", confidence: 1 }],
});

test("the same seed gives the same scores, and another seed doesn't", () => {
  const score = (seed) => scoreSeed(seed, 10, { options: { results: 20 } });
  assert.deepEqual(score("a"), score("a"));
  assert.notDeepEqual(score("a"), score("b"));
});

test("no method sees the truth", () => {
  const truth = ["weakest", "grades"];
  for (const student of buildCases(SMALL)) {
    const known = new Proxy(student, {
      get: (target, name) => {
        assert.ok(!truth.includes(name), `${String(name)} was read`);
        return target[name];
      },
    });
    for (const { rank } of Object.values(METHODS)) {
      const ranking = rank(known);
      assert.equal(new Set(ranking).size, ranking.length);
      assert.ok(ranking.length > 0 && ranking.length <= LIST_LENGTH);
    }
  }
});

test("materials on the two truly weakest topics are relevant", () => {
  for (const { weakest, grades, materials } of buildCases(SMALL)) {
    const count = (grade) => [...grades.values()].filter((value) => value === grade).length;
    assert.deepEqual([count(2), count(1), count(0)], [3, 3, 12]);
    assert.ok(materials.every((m) => (grades.get(m._id) === 2) === (m.topicId === weakest)));
  }
  const grades = new Map([
    ["best", 2],
    ["good", 1],
    ["bad", 0],
  ]);
  const scores = (ranking) => Object.values(METRICS).map((score) => score(ranking, { grades }));
  assert.deepEqual(scores(["best", "good"]), [1, 2 / 3, 1, 1]);
  assert.equal(METRICS["Weakest topic first"](["good", "best"], { grades }), 0);
});

test("weak topics come first, then the lowest ones, and the newest materials without results", () => {
  const materials = [
    material("m1", "trees"),
    material("m2", "graphs"),
    material("m3", "sorting", 9),
  ];
  const events = [event("trees", 0, 1), event("graphs", 1, 1)];
  assert.deepEqual(METHODS.ours.rank({ materials, events }), ["m1"]);
  const more = [...events, event("trees", 0, 2), event("graphs", 1, 2)];
  assert.deepEqual(METHODS.ours.rank({ materials, events: more }), ["m1", "m2"]);
  assert.deepEqual(METHODS.weakOnly.rank({ materials, events: more }), ["m1"]);
  assert.equal(METHODS.ours.rank({ materials, events: [events[1]] })[0], "m3");
});

test("recency counts for SyncAcademy and not for the plain average", () => {
  const materials = [material("m1", "trees"), material("m2", "graphs")];
  const events = [
    ...[0, 0, 0, 1, 1, 1].map((score, i) => event("trees", score, i)),
    ...[1, 1, 1, 0, 0, 0].map((score, i) => event("graphs", score, i)),
  ];
  assert.deepEqual(METHODS.ours.rank({ materials, events }, { halfLife: 1 }), ["m2", "m1"]);
  assert.deepEqual(
    METHODS.accuracy.rank({ materials, events }),
    METHODS.ours.rank({ materials, events }, { halfLife: Infinity }),
  );
});

test("conditions change only what they name", () => {
  const plain = buildCases(SMALL);
  const events = (cases) => cases.map((student) => student.events);
  const tags = (cases) => cases.flatMap(({ materials }) => materials.map((m) => m.topicTags[0]));

  assert.ok(plain.every((student) => student.events.length === 35));
  assert.ok(buildCases({ ...SMALL, results: 0 }).every((s) => s.events.length === 0));

  const untagged = buildCases({ ...SMALL, materialTags: { missing: 1 } });
  assert.ok(tags(untagged).every((tag) => tag === undefined));
  assert.deepEqual(events(untagged), events(plain));

  const wrong = buildCases({ ...SMALL, materialTags: { wrong: 1 } });
  assert.ok(
    wrong.every(({ materials }) => materials.every((m) => m.topicTags[0].topicId !== m.topicId)),
  );
  assert.deepEqual(
    wrong.map((student) => student.grades),
    plain.map((student) => student.grades),
    "the truth doesn't follow the tags",
  );

  const lost = buildCases({ ...SMALL, questionTags: { missing: 1 } });
  assert.ok(lost.every((student) => student.events.length === 0));

  const changed = buildCases({ ...SMALL, results: 40, change: true });
  for (const student of changed) {
    assert.equal(student.events.length, 40);
    const topics = new Set(student.materials.map((m) => m.topicId));
    assert.ok(student.events.every(({ topicId }) => topics.has(topicId)));
  }
});

test("the conditions that repeat the main one give its scores", () => {
  const main = scoreSeed("same", 10, CONDITIONS[MAIN]);
  for (const key of SAME_AS_MAIN)
    assert.deepEqual(scoreSeed("same", 10, CONDITIONS[key]), main, key);
});

test("a chart has a line, a shape and a name for each series", () => {
  const points = [0.2, 0.4].map((value) => ({ value, interval: [value - 0.1, value + 0.1] }));
  const svg = drawLineChart({
    title: "A < B",
    xLabel: "x",
    yLabel: "y",
    ticks: [1, 2],
    series: [
      { label: "One & two", color: "blue", points },
      { label: "Three", color: "orange", points },
    ],
  });
  assert.match(svg, /One &amp; two/);
  assert.match(svg, /A &lt; B/);
  assert.match(svg, /Simulated students/);
  assert.equal(svg.match(/stroke-linejoin/g).length, 2);
  assert.doesNotMatch(svg, /NaN|undefined/);
});
