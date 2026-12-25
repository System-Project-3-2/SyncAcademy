// SPDX-License-Identifier: MIT
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { runSelfEvaluation } from "../services/selfEvaluator.js";

const { fetch } = globalThis;
const { log, warn } = console;
beforeEach(() => {
  console.log = console.warn = () => {};
});
afterEach(() => {
  globalThis.fetch = fetch;
  Object.assign(console, { log, warn });
});

const evaluate = (reply, options = {}) => {
  globalThis.fetch = async () => {
    if (reply instanceof Error) throw reply;
    return Response.json({ message: { content: reply } });
  };
  return runSelfEvaluation({
    question: "What is a stack?",
    answer: "Last in, first out.",
    retrievedDocs: [{ text: "LIFO" }],
    ...options,
  });
};
const scores = (fields = {}) =>
  JSON.stringify({
    faithfulness: 0.9,
    coverage: 0.8,
    confidence: 0.7,
    supported: "YES",
    ...fields,
  });

test("a clean reply is used as it is", async () => {
  assert.deepEqual(await evaluate(scores()), {
    faithfulness: 0.9,
    coverage: 0.8,
    confidence: 0.7,
    supported: "YES",
    parse_failed: false,
    pass: true,
  });
});

test("scores are found inside code fences and extra text", async () => {
  const result = await evaluate(`Here you go:\n\`\`\`json\n${scores()}\n\`\`\`\nDone.`);
  assert.equal(result.parse_failed, false);
  assert.equal(result.faithfulness, 0.9);
});

test("impossible scores are corrected", async () => {
  const capped = await evaluate(scores({ coverage: 0.4, confidence: 1 }));
  assert.equal(capped.confidence, 0.4, "confidence can't be higher than coverage");
  const strange = await evaluate(scores({ faithfulness: 7, supported: "VERDICT" }));
  assert.equal(strange.faithfulness, 0.5);
  assert.equal(strange.supported, "PARTIAL");
  assert.equal(
    (await evaluate(scores({ confidence: undefined }))).confidence,
    0.8,
    "missing: uses faithfulness, capped",
  );
});

test("an unsupported or weak answer does not pass", async () => {
  assert.equal((await evaluate(scores({ supported: "NO" }))).pass, false);
  assert.equal((await evaluate(scores({ faithfulness: 0.2, coverage: 0.2 }))).pass, false);
  assert.equal((await evaluate(scores(), { threshold: 0.95 })).pass, false);
});

test("nonsense or a failed model never throws, and is marked as failed", async () => {
  for (const reply of ["I think it is good", "{broken", new TypeError("fetch failed")]) {
    const result = await evaluate(reply);
    assert.equal(result.parse_failed, true);
    assert.equal(result.confidence, 0.5);
  }
  assert.equal((await evaluate(scores(), { retrievedDocs: undefined })).parse_failed, false);
});
