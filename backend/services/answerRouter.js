// SPDX-License-Identifier: MIT
/**
 * Decides where an answer should come from. Plain rules only: no model call.
 *
 * Similarity alone cannot spot a partly covered question ("Singleton pattern in
 * Rust" scores as high as "Singleton pattern"), so the score is combined with a
 * check that the question's key terms really appear in the retrieved chunks.
 */
import { aiSettings } from "../config/aiConfig.js";

// ── Key terms ─────────────────────────────────────────────────────────────────

// Words that say nothing about the topic of a question.
const FILLER_WORDS = new Set(
  `a about above after again all also am an and another any are as ask at be because been before being
  below between both but by can cannot compare compared comparison could define defined definition
  describe did differ difference differences different do does doing done each easy example examples
  explain explained first for from get give given gives good had has have having he hello help her here
  hey hi him his how however i if implement implemented implementing important improve improves in into
  is it its just key kind know last let like list made main make makes many may me mean meaning means
  might more most much must my name need no not now of off ok okay on one only or other our out over
  please possible purpose question quite rather really role same second shall she short should show
  simple simply since so some steps such summarize summary tell than thank thanks that the their them
  then there these they thing things this those three through to too two type types understand
  until up us use used uses using various versus very vs want was way we were what whats when where
  whether which while who whose why will with within without word words work working works would write
  yes you your`.split(/\s+/),
);

const tokenize = (text) => text.match(/[\p{L}\p{N}]+/gu) || [];

/** Named technologies such as "5G", "LLVM", "AlphaZero" or a mid-sentence "Rust". */
const isProperName = (word, index) =>
  /\p{N}/u.test(word) || /\p{L}\p{Lu}/u.test(word) || (index > 0 && /^\p{Lu}/u.test(word));

export const extractKeyTerms = (question) => {
  const terms = new Map();
  tokenize(question).forEach((word, index) => {
    const text = word.toLowerCase();
    if (text.length < 2 || FILLER_WORDS.has(text) || terms.has(text)) return;
    terms.set(text, { text, proper: isProperName(word, index) });
  });
  return [...terms.values()];
};

// Long words match by stem ("estimation" ~ "estimated"); short ones must match whole.
const termPattern = (term) =>
  term.length > 5
    ? new RegExp(`(?<![\\p{L}\\p{N}])${term.slice(0, Math.max(5, term.length - 3))}`, "iu")
    : new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/s$/, "")}s?(?![\\p{L}\\p{N}])`, "iu");

export const measureTermCoverage = (question, chunks) => {
  const terms = extractKeyTerms(question);
  const text = chunks.map((c) => `${c.title || ""} ${c.courseTitle || ""} ${c.text}`).join("\n");
  const missing = terms.filter((term) => !termPattern(term.text).test(text));
  return {
    coverage: terms.length === 0 ? 0 : 1 - missing.length / terms.length,
    missingProperName: missing.some((term) => term.proper),
  };
};

// ── Question kinds ────────────────────────────────────────────────────────────

const OWN_MATERIAL =
  "lectures?|notes?|slides?|materials?|class(?:es)?|chapters?|assignments?|quiz(?:zes)?";
const ABOUT_OWN_MATERIAL = new RegExp(
  `\\b(?:latest|newest|recent|current|today'?s?|this week'?s?)\\s+(?:\\w+\\s+)?(?:${OWN_MATERIAL})\\b`,
  "i",
);
const CURRENT_FACT = [
  /\b(?:today|tonight|yesterday|tomorrow|right now|currently|nowadays|breaking news|news|up[- ]to[- ]date)\b/i,
  /\b(?:newest|most recent|recent|this (?:week|month|year|season))\b/i,
  /\blatest\b(?!\s+(?:start|finish|time))/i, // "latest start time" is a scheduling term
  /\bcurrent\s+(?:\w+\s+)?(?:president|prime minister|minister|chancellor|king|queen|leader|head|ceo|chairman|captain|champion|holder|version|release|price|rate|status|population|ranking|weather|temperature)\b/i,
  /\b(?:weather|temperature|forecast) (?:in|for|at)\b/i,
  /\b(?:stock price|share price|exchange rate|live score)\b/i,
];
const FIRST_UNKNOWN_YEAR = 2024; // the local model's knowledge ends around 2023

/** True for questions whose answer changes over time. */
export const needsCurrentInfo = (question) => {
  if (ABOUT_OWN_MATERIAL.test(question)) return false;
  if (CURRENT_FACT.some((pattern) => pattern.test(question))) return true;
  return (question.match(/\b20\d{2}\b/g) || []).some((year) => Number(year) >= FIRST_UNKNOWN_YEAR);
};

/**
 * True for who/when/how-many questions about something specific. Small local
 * models answer these confidently and wrongly, so they count as "unsure".
 */
export const isFactLookup = (question) => {
  const q = question.trim();
  if (/\b(?:you|your|i|me|my)\b/i.test(q)) return false;
  if (/^who(?:'s|\s+\w+)/i.test(q)) return true;
  if (/^(?:when|where)\s+(?:did|was|were|is|are)\b/i.test(q)) return true;
  if (/\b(?:what|which) year\b/i.test(q)) return true;
  return (
    /\bhow (?:many|much|old|tall|high|far)\b/i.test(q) && extractKeyTerms(q).some((t) => t.proper)
  );
};

/** "What topics are covered in the uploaded materials?" is answered from the material list. */
export const asksAboutMaterialList = (question) =>
  new RegExp(
    `\\b(?:what|which|list|show)\\b.*\\b(?:uploaded|available|my|course|have)\\b.*\\b(?:${OWN_MATERIAL}|topics?|courses?)\\b`,
    "i",
  ).test(question) &&
  /\b(?:uploaded|available|do i have|topics|which courses|what courses)\b/i.test(question);

const UNSURE_ANSWER =
  /\b(?:i (?:do not|don't|am not|'m not|could not|couldn't|cannot|can't) (?:have|know|sure|aware|find|provide|verify|confirm)|i'm not (?:sure|aware|familiar)|(?:my )?knowledge cut-?off)\b/i;

/** The model admitted it does not know, so a web search is worth trying. */
export const soundsUnsure = (answer) => UNSURE_ANSWER.test(answer.slice(0, 200));

// ── Routing ───────────────────────────────────────────────────────────────────

/**
 * @param {number|null} params.bestScore - best similarity, or null if the retrieval
 *   strategy has none (bm25). Then only the key terms decide.
 * @returns {{match: 'strong'|'partial'|'none', useWeb: boolean, coverage: number}}
 */
export const chooseRoute = ({ question, chunks, bestScore, settings = aiSettings().tutor }) => {
  const { coverage, missingProperName } = measureTermCoverage(question, chunks);
  const isRelated =
    bestScore === null
      ? coverage >= settings.partialTermCoverage
      : bestScore >= settings.partialScore && coverage > 0;

  let match = "none";
  if (chunks.length > 0 && !settings.relevanceGate) {
    match = "strong";
  } else if (chunks.length > 0 && isRelated) {
    const fullyCovered =
      (bestScore === null || bestScore >= settings.strongScore) &&
      coverage >= settings.strongTermCoverage &&
      !missingProperName;
    match = fullyCovered ? "strong" : "partial";
  }

  const useWeb = needsCurrentInfo(question) || (match !== "strong" && isFactLookup(question));
  return { match, useWeb, coverage };
};

/** Combine what is actually available into the final route name. */
export const nameRoute = (match, hasWebResults) => {
  if (hasWebResults) return match === "none" ? "web" : "materials+web";
  return { strong: "materials", partial: "materials+general", none: "general" }[match];
};
