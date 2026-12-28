// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv, toCsv } from "../lib/csv.js";
import { blindId, combineLabels, pairedValues, readAiCheck, readLabels } from "../lib/labels.js";
import { agreementRows, quizTable, tutorTable } from "../lib/report.js";
import { toLatex } from "../lib/tables.js";

const grade = (id, value) => ({ id, grade: value });

test("CSV keeps commas, quotes and new lines", () => {
  const rows = [
    { id: "1", text: 'a, "b"\nc' },
    { id: "2", text: "" },
  ];
  assert.deepEqual(parseCsv(toCsv(["id", "text"], rows)), rows);
  assert.deepEqual(parseCsv("\uFEFFid,grade\r\nx,2\r\n"), [grade("x", "2")]);
});

test("labels are ready only when both people finished and differences are resolved", () => {
  const ids = ["x", "y"];
  const a = [grade("x", "2"), grade("y", "1")];
  const b = [grade("x", "2"), grade("y", "0")];
  const combine = (files) => combineLabels("search", ids, { a: [], b: [], final: [], ...files });

  assert.match(combine({}).problem, /2 of 2 items not labelled by annotator a/);
  assert.match(
    combine({ a, b: b.slice(0, 1) }).problem,
    /1 of 2 items not labelled by annotator b/,
  );
  assert.match(combine({ a, b }).problem, /1 differences not resolved/);
  assert.match(combine({ a, b: [b[0], grade("y", "7")] }).problem, /annotator b/);

  const done = combine({ a, b, final: [grade("y", "1"), grade("x", "0")] });
  assert.equal(done.ready, true);
  assert.equal(done.agreed.get("y").grade, "1");
  assert.equal(done.agreed.get("x").grade, "2", "the final file can't change what both agreed on");
  assert.equal(combineLabels("search", [], { a, b, final: [] }).ready, false);
});

test("joint corrections change equal labels only, and not the agreement", () => {
  const files = {
    a: [grade("x", "0"), grade("y", "1")],
    b: [grade("x", "0"), grade("y", "0")],
    final: [grade("y", "1")],
  };
  const combine = (...corrected) => combineLabels("search", ["x", "y"], { ...files, corrected });
  const before = combine();
  const after = combine(grade("x", "2"));
  assert.equal(before.corrected, 0);
  assert.equal(after.corrected, 1);
  assert.equal(after.agreed.get("x").grade, "2");
  assert.deepEqual(agreementRows("search", after), agreementRows("search", before));
  assert.match(combine(grade("y", "2")).problem, /1 rows of search-corrected.csv/);
  assert.match(combine(grade("z", "2"), grade("x", "7")).problem, /2 rows/);
});

test("the AI check only doubts equal grades, and each time suggests another one", () => {
  const { a, b } = readLabels("search");
  const [gradeA, gradeB] = [a, b].map((rows) => new Map(rows.map((row) => [row.id, row.grade])));
  const doubted = readAiCheck();
  assert.equal(new Set(doubted.map(({ id }) => id)).size, doubted.length);
  for (const { id, grade: suggested, isSure, reason } of doubted) {
    assert.equal(gradeA.get(id), gradeB.get(id), id);
    assert.ok(["0", "1", "2"].includes(suggested) && suggested !== gradeA.get(id), id);
    assert.ok(["yes", "no"].includes(isSure) && reason, id);
  }
});

test("fields that are not asked are not compared", () => {
  const files = {
    a: [{ id: "x", answered: "0", grounded: "2", correct: "" }],
    b: [{ id: "x", answered: "0", grounded: "", correct: "" }],
    final: [],
  };
  const labels = combineLabels("tutor", ["x"], files);
  assert.equal(labels.ready, true);
  assert.deepEqual(pairedValues("tutor", "grounded", labels.pairs), [[], []]);
  assert.equal(agreementRows("tutor", labels)[1]["Cohen's kappa"], "-");
});

test("the tutor table counts refusals, and self-evaluation blocks answers", () => {
  const questions = [
    { id: "q1", kind: "answerable" },
    { id: "q2", kind: "answerable" },
    { id: "x1", kind: "off-topic" },
  ];
  const outputs = [
    ["q1", true],
    ["q2", false],
    ["x1", false],
  ].map(([question, passed]) => ({
    id: `${question}|gated`,
    question,
    condition: "gated",
    metadata: { passed },
  }));
  const label = { answered: "1", grounded: "2", correct: "2" };
  const agreed = new Map([
    [blindId("q1|gated"), label],
    [blindId("q2|gated"), { ...label, correct: "1" }],
    [blindId("x1|gated"), { answered: "0" }],
  ]);
  const [gated, evaluated] = tutorTable({ questions, outputs, agreed }).rows;
  assert.match(gated["Wrongly refused"], /^0\.0%/);
  assert.match(gated["Fully correct"], /^50\.0%/);
  assert.match(gated["Off-topic refused"], /^100\.0%/);
  assert.match(evaluated["Wrongly refused"], /^50\.0%/);
  assert.match(evaluated["Fully correct"], /^100\.0%/);
  assert.equal(evaluated["n (answered)"], 1);
});

test("the quiz table reports each judgement and all four together", () => {
  const good = { keyCorrect: "1", singleCorrect: "1", clear: "1", supported: "1" };
  const agreed = new Map([
    [blindId("p1"), good],
    [blindId("p2"), { ...good, clear: "0" }],
  ]);
  const outputs = [
    { id: "p1", question: {}, passedFilter: true },
    { id: "p2", question: {}, passedFilter: false },
    { id: "p3", question: null, passedFilter: null },
  ];
  const [all, kept] = quizTable({ outputs, agreed }).rows;
  assert.equal(all.n, 2);
  assert.match(all.Clear, /^50\.0%/);
  assert.match(all["Correct key"], /^100\.0%/);
  assert.match(all["All four"], /^50\.0%/);
  assert.equal(kept.n, 1);
});

test("LaTeX escapes special characters", () => {
  const text = toLatex({ name: "t", caption: "50% & more", columns: ["a_b"], rows: [{ a_b: 1 }] });
  assert.match(text, /50\\% \\& more/);
  assert.match(text, /a\\_b/);
  assert.match(text, /\{r\}/);
});
