// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test from "node:test";
import { aiSettings } from "../config/aiConfig.js";
import {
  asksAboutMaterialList,
  chooseRoute,
  isFactLookup,
  nameRoute,
  needsCurrentInfo,
  soundsUnsure,
} from "../services/answerRouter.js";
import { dependsOnHistory } from "../services/followUpRewriter.js";
import { removeInventedReferences } from "../services/ragService.js";

const singleton = [
  { text: "Singleton is a creational design pattern with only one instance.", score: 0.85 },
];

test("strong, partial and no match are told apart", () => {
  const match = (question, bestScore, chunks = singleton) =>
    chooseRoute({ question, chunks, bestScore }).match;
  assert.equal(match("What is the Singleton design pattern?", 0.85), "strong");
  assert.equal(match("How is the Singleton pattern implemented in Rust?", 0.81), "partial");
  assert.equal(match("What is the Singleton design pattern?", 0.68), "partial");
  assert.equal(match("What is photosynthesis?", 0.7), "none"); // score alone is not enough
  assert.equal(match("What is the Singleton design pattern?", 0.5), "none");
  assert.equal(match("What is HTTP?", 0, []), "none");

  // The evaluation can turn the check off
  const settings = { ...aiSettings().tutor, relevanceGate: false };
  const ungated = { question: "What is photosynthesis?", bestScore: 0.1, settings };
  assert.equal(chooseRoute({ ...ungated, chunks: singleton }).match, "strong");
  assert.equal(chooseRoute({ ...ungated, chunks: [] }).match, "none");
});

test("the web is used only for current facts and uncovered fact lookups", () => {
  for (const q of [
    "What is the latest version of Python?",
    "Who is the current president of the USA?",
    "What is the weather in Dhaka today?",
    "Which AI models were released in 2026?",
  ])
    assert.ok(needsCurrentInfo(q), q);
  for (const q of [
    "What is photosynthesis?",
    "What is the current node in BFS?",
    "Summarize the latest lecture notes",
    "What is the latest start time in critical path analysis?",
    "Explain the least recently used policy",
  ])
    assert.ok(!needsCurrentInfo(q), q);

  assert.ok(isFactLookup("Who won the Nobel Prize in Physics in 1987?"));
  assert.ok(!isFactLookup("Who are you?"));
  assert.ok(!isFactLookup("When should I use a hash table?"));
  // Facts the materials only touch on are looked up; covered ones are not.
  assert.ok(
    chooseRoute({ question: "Who invented Singleton?", chunks: singleton, bestScore: 0.68 }).useWeb,
  );
  assert.ok(
    !chooseRoute({ question: "Explain Singleton", chunks: singleton, bestScore: 0.85 }).useWeb,
  );
  assert.ok(!chooseRoute({ question: "Explain quicksort", chunks: [], bestScore: 0 }).useWeb);
});

test("route names combine the sources that were available", () => {
  assert.equal(nameRoute("strong", false), "materials");
  assert.equal(nameRoute("partial", false), "materials+general");
  assert.equal(nameRoute("none", false), "general");
  assert.equal(nameRoute("none", true), "web");
  assert.equal(nameRoute("partial", true), "materials+web");
});

test("only questions that need the conversation are rewritten", () => {
  const history = [
    { role: "user", content: "What is HTTP?" },
    { role: "assistant", content: "HTTP is a protocol." },
  ];
  for (const q of [
    "What are its advantages?",
    "why?",
    "What about HTTPS?",
    "Give me an example",
    "Is that secure?",
  ])
    assert.ok(dependsOnHistory(q, history), q);
  for (const q of [
    "What is TCP flow control?",
    "Explain an algorithm that finds the shortest path in a graph",
  ])
    assert.ok(!dependsOnHistory(q, history), q);
  assert.ok(!dependsOnHistory("What are its advantages?", []));
});

test("made-up citations and links are removed, real ones are kept", () => {
  const answer =
    "HTTP is stateless [1] [7]. See https://real.example/a and https://fake.example/b or [docs](https://fake.example/c).";
  assert.equal(
    removeInventedReferences(answer, 1, "source https://real.example/a"),
    "HTTP is stateless [1]. See https://real.example/a and or docs.",
  );
  assert.equal(
    removeInventedReferences("According to <web_results> [1], yes.", 1, ""),
    "According to [1], yes.",
  );
  assert.equal(removeInventedReferences("Use a[10] in C", 0, ""), "Use a[10] in C");
});

test("material list questions and unsure answers are recognised", () => {
  assert.ok(asksAboutMaterialList("What topics are covered in the uploaded materials?"));
  assert.ok(!asksAboutMaterialList("What is a material in physics?"));
  assert.ok(soundsUnsure("I couldn't find any information on that."));
  assert.ok(!soundsUnsure("Photosynthesis converts light into energy."));
});
