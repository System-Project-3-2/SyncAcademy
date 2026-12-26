// SPDX-License-Identifier: MIT
/**
 * Answers a student's question.
 *
 *   1. Rewrite follow-ups into standalone questions (only when needed)
 *   2. Search the uploaded materials, always
 *   3. Choose the route from scores and rules (answerRouter.js)
 *   4. Search the web, only for current or uncertain facts
 *   5. Stream the model's answer, then remove citations and links it made up
 */
import {
  AI_CONFIG_VERSION,
  aiSettings,
  GENERATION,
  MATERIALS_ONLY_INSTRUCTION,
  NOT_COVERED_ANSWER,
  NOT_SEARCHED_NOTICE,
  PROMPT_HASH,
  ROUTE_INSTRUCTIONS,
  SEARCH_FAILED_ANSWER,
  STALE_NOTICE,
  SYSTEM_PROMPT,
} from "../config/aiConfig.js";
import { withoutMarkers } from "../utils/untrustedText.js";
import {
  asksAboutMaterialList,
  chooseRoute,
  extractKeyTerms,
  nameRoute,
  soundsUnsure,
} from "./answerRouter.js";
import { embeddingConfig } from "./embeddingServices.js";
import { dependsOnHistory, rewriteFollowUp } from "./followUpRewriter.js";
import { OLLAMA_MODEL, streamChat } from "./ollamaService.js";
import { analyzeQuery } from "./queryAnalyzer.js";
import { findMaterials, preloadChunks, retrieve } from "./retrieval/index.js";
import { runSelfEvaluation } from "./selfEvaluator.js";
import { searchWeb } from "./webSearchService.js";

const MAX_CHUNKS_WITH_WEB = 2; // web passages need room in the prompt too
const MAX_HISTORY_CHARS = 300;
const MAX_LISTED_MATERIALS = 40;
const WARM_UP_INTERVAL_MS = 5 * 60 * 1000;
let lastWarmUp = 0;

// ── Retrieval ─────────────────────────────────────────────────────────────────

/** The chunks good enough to answer from, best first. */
export const findChunks = async (queries, materialScope, { retrieval, tutor }, sources = {}) => {
  const { results } = await retrieve({
    queries,
    materialScope,
    strategy: retrieval.tutorStrategy,
    settings: retrieval,
    ...sources,
  });
  const seen = new Set();
  const ranked = results.filter(
    ({ text }) =>
      (text.match(/\p{L}{2,}/gu) || []).length >= tutor.minChunkWords &&
      !seen.has(text) &&
      seen.add(text),
  );

  const similarities = ranked.map((c) => c.similarity).filter((value) => value !== null);
  // Strategies without similarities (bm25) leave the decision to the key terms
  if (ranked.length > 0 && similarities.length === 0) {
    return { chunks: ranked.slice(0, tutor.maxChunks), bestScore: null };
  }
  const bestScore = similarities.reduce((best, value) => Math.max(best, value), 0);
  const minScore = tutor.relevanceGate
    ? Math.max(tutor.partialScore, bestScore - tutor.maxScoreGap)
    : -1;
  return {
    chunks: ranked.filter((c) => c.similarity >= minScore).slice(0, tutor.maxChunks),
    bestScore,
  };
};

/** Never throws: when the materials can't be searched the tutor can still answer. */
const searchMaterials = async (question, queries, materialScope, settings, sources) => {
  try {
    if (asksAboutMaterialList(question)) {
      const materials = await findMaterials(materialScope);
      if (materials.length > 0) {
        const lines = materials.map(
          (m) => `${m.courseNo} ${m.courseTitle}${m.title ? `: ${m.title}` : ""}`,
        );
        return { materialList: [...new Set(lines)].slice(0, MAX_LISTED_MATERIALS).join("\n") };
      }
    }
    if (extractKeyTerms(question).length === 0) return { chunks: [], bestScore: 0 }; // "Hello"
    return await findChunks(queries, materialScope, settings, sources);
  } catch (error) {
    console.error("[Chat] Material search failed:", error.message);
    return { chunks: [], bestScore: 0, failed: true };
  }
};

// ── Sources ───────────────────────────────────────────────────────────────────

/** "page 3", "pages 3-4", "slide 7", or "" when unknown. */
const describeLocation = ({ page, pageEnd, pageType }) => {
  if (!page || !pageType) return "";
  return pageEnd > page ? `${pageType}s ${page}-${pageEnd}` : `${pageType} ${page}`;
};

/** Number each place that is cited: a page or slide of a material, or a web page. */
const numberSources = (chunks, webPassages) => {
  const sources = new Map();
  const add = (key, source) => {
    if (!sources.has(key)) sources.set(key, source);
    return [...sources.keys()].indexOf(key) + 1;
  };
  const materials = chunks.map((c) => ({
    text: c.text,
    label: [[c.courseNo, c.title || c.courseTitle].filter(Boolean).join(" - "), describeLocation(c)]
      .filter(Boolean)
      .join(", "),
    number: add(`${c.materialId} ${describeLocation(c)}`, {
      kind: "material",
      title: c.title,
      courseTitle: c.courseTitle,
      courseNo: c.courseNo,
      type: c.type,
      fileUrl: c.fileUrl,
      page: c.page,
      pageEnd: c.pageEnd,
      pageType: c.pageType,
      relevance: c.similarity ?? c.overlap,
    }),
  }));
  const web = webPassages.map((p) => ({
    text: p.text,
    label: p.title,
    number: add(p.url, { kind: "web", title: p.title, url: p.url, relevance: p.score }),
  }));
  return { sources: [...sources.values()], materials, web };
};

// ── Prompt ────────────────────────────────────────────────────────────────────

/** Uploaded and web text is untrusted: it must not be able to close its own block. */
const asData = (tag, passages) => {
  if (passages.length === 0) return "";
  const body = passages
    .map((p) => withoutMarkers(`[${p.number}] ${p.label}: ${p.text}`))
    .join("\n\n");
  return `<${tag}>\n${body}\n</${tag}>\n\n`;
};

const buildMessages = ({
  question,
  standaloneQuestion,
  history,
  route,
  materials,
  web,
  materialList,
  materialsOnly,
}) => {
  const context = materialList
    ? `<materials>\n${withoutMarkers(materialList)}\n</materials>\n\n`
    : asData("materials", materials) + asData("web_results", web);
  const instruction = materialList
    ? "The materials above are the full list of uploads. Answer from this list."
    : materialsOnly
      ? MATERIALS_ONLY_INSTRUCTION
      : ROUTE_INSTRUCTIONS[route];
  const today = web.length > 0 ? `Today's date: ${new Date().toDateString()}\n` : "";
  const meaning = standaloneQuestion === question ? "" : `\n(Topic: ${standaloneQuestion})`;

  return [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((m) => ({ role: m.role, content: m.content.slice(0, MAX_HISTORY_CHARS) })),
    {
      role: "user",
      content: `${context}${today}${instruction}\n\nQuestion: ${question}${meaning}`,
    },
  ];
};

// ── Answer clean-up ───────────────────────────────────────────────────────────

/** Remove prompt tags, source numbers that don't exist and links that weren't in the reference text. Code like a[10] is kept. */
export const removeInventedReferences = (answer, sourceCount, referenceText) => {
  const isKnown = (url) => referenceText.includes(url.replace(/[.,;:!?]+$/, ""));
  return answer
    .replace(/<\/?(?:materials|web_results)>\s?/gi, "")
    .replace(/(?<!\w)\[(\d{1,2})\](?!\()/g, (tag, n) =>
      Number(n) >= 1 && Number(n) <= sourceCount ? tag : "",
    )
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (link, text, url) =>
      isKnown(url) ? link : text,
    )
    .replace(/ ?(https?:\/\/[^\s)\]>"']+)/g, (match, url) => (isKnown(url) ? match : ""))
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();
};

// ── Record of settings ────────────────────────────────────────────────────────

/** Saved with each answer, so it is known later what produced it. */
const describeSettings = ({ retrieval, tutor }) => ({
  configVersion: AI_CONFIG_VERSION,
  promptHash: PROMPT_HASH,
  chatModel: OLLAMA_MODEL,
  embeddingModel: embeddingConfig().model,
  generation: GENERATION,
  retrieval,
  tutor,
});

const round = (value) => (value === null ? null : Number(value.toFixed(3)));

// ── Main ──────────────────────────────────────────────────────────────────────

/**
 * Load the model, the system prompt and the user's materials before the first question,
 * which would otherwise wait for all three. Never throws.
 */
export const warmUp = async (materialScope) => {
  const isModelWarm = Date.now() - lastWarmUp < WARM_UP_INTERVAL_MS;
  if (!isModelWarm) lastWarmUp = Date.now();
  await Promise.allSettled([
    preloadChunks(materialScope),
    isModelWarm ||
      streamChat(
        [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: "Hi" },
        ],
        { maxTokens: 1 },
      ),
  ]);
};

/**
 * @param {object} params
 * @param {string} params.question
 * @param {Array<{role: string, content: string}>} [params.history] - earlier messages, oldest first
 * @param {object} params.materialScope - Material query limiting what this user may read
 * @param {(event: object) => void} [params.onEvent] - receives route, token and reset events
 * @param {AbortSignal} [params.signal]
 * @param {object} [params.settings] - from aiSettings()
 * @param {{loadLibrary?: Function, embed?: Function, searchWeb?: Function}} [params.sources] -
 *   evaluation only: replaces the database, the embedding service or the web
 * @returns {Promise<{answer: string, sources: Array, metadata: object}>}
 */
export const answerQuestion = async ({
  question,
  history = [],
  materialScope,
  onEvent = () => {},
  signal,
  settings = aiSettings(),
  sources: { searchWeb: findPages = searchWeb, ...library } = {},
}) => {
  // Checked here, because a failed search is otherwise tolerated
  if (!materialScope) throw new Error("materialScope is required");

  const materialsOnly = settings.tutor.answerScope === "materials";
  const startedAt = Date.now();
  const latency = {};
  const timed = async (name, work) => {
    const start = Date.now();
    try {
      return await work();
    } finally {
      latency[name] = (latency[name] || 0) + Date.now() - start;
    }
  };

  // 1. Standalone question
  const isFollowUp = dependsOnHistory(question, history);
  const standaloneQuestion = isFollowUp
    ? await timed("rewrite", () => rewriteFollowUp(question, history, signal))
    : question;

  // 2. Materials
  const { queryType, complexity, expandedQueries } = analyzeQuery(standaloneQuestion);
  const found = await timed("retrieval", () =>
    searchMaterials(standaloneQuestion, expandedQueries, materialScope, settings, library),
  );
  const { materialList, bestScore = 0 } = found;

  // 3. Route
  const decision = materialList
    ? { match: "strong", useWeb: false, coverage: 1 }
    : chooseRoute({
        question: standaloneQuestion,
        chunks: found.chunks,
        bestScore,
        settings: settings.tutor,
      });
  if (materialsOnly) decision.useWeb = false;
  const { match, coverage } = decision;
  const chunks = match === "none" || materialList ? [] : found.chunks;

  // 4. Web
  let webAttempted = false;
  const findOnWeb = () => {
    webAttempted = true;
    return timed("webSearch", () => findPages(standaloneQuestion));
  };

  // 5. Answer
  let route;
  let references;
  const generate = async (webPassages) => {
    const hasWeb = webPassages.length > 0;
    route = materialsOnly ? "materials" : nameRoute(match, hasWeb);
    references = numberSources(hasWeb ? chunks.slice(0, MAX_CHUNKS_WITH_WEB) : chunks, webPassages);
    const notice = [found.failed && NOT_SEARCHED_NOTICE, webAttempted && !hasWeb && STALE_NOTICE]
      .filter(Boolean)
      .map((text) => `${text}\n\n`)
      .join("");
    onEvent({ type: "route", route });
    if (notice) onEvent({ type: "token", text: notice });

    const reply = await timed("generation", () =>
      streamChat(
        buildMessages({
          question,
          standaloneQuestion,
          history: isFollowUp ? history.slice(-2) : [],
          route,
          materialList,
          materialsOnly,
          ...references,
        }),
        {
          maxTokens: settings.tutor.maxAnswerTokens,
          signal,
          onToken: (text) => {
            latency.firstToken ??= Date.now() - startedAt;
            onEvent({ type: "token", text });
          },
        },
      ),
    );
    return notice + reply;
  };

  /** The fixed reply when only materials may be used and none fit. No model is involved. */
  const refuse = () => {
    route = "not-covered";
    references = numberSources([], []);
    const text = found.failed ? SEARCH_FAILED_ANSWER : NOT_COVERED_ANSWER;
    onEvent({ type: "route", route });
    onEvent({ type: "token", text });
    return text;
  };

  let answer =
    materialsOnly && match === "none"
      ? refuse()
      : await generate(decision.useWeb ? await findOnWeb() : []);

  // The model said it doesn't know: try the web once before giving up.
  if (route === "general" && !webAttempted && soundsUnsure(answer)) {
    const webPassages = await findOnWeb();
    if (webPassages.length > 0) {
      onEvent({ type: "reset" });
      answer = await generate(webPassages);
    }
  }

  const { sources, materials, web } = references;
  const referenceText = [
    question,
    ...[...materials, ...web].map((p) => p.text),
    ...sources.map((s) => s.url || ""),
  ].join("\n");
  answer =
    removeInventedReferences(answer, sources.length, referenceText) ||
    "I was unable to generate a response. Please try rephrasing your question.";

  // Optional research scores. They are recorded only and never block an answer.
  const evaluation =
    settings.tutor.selfEvaluation && chunks.length > 0
      ? await timed("evaluation", () =>
          runSelfEvaluation({ question: standaloneQuestion, answer, retrievedDocs: chunks }),
        )
      : null;

  latency.total = Date.now() - startedAt;
  const metadata = {
    route,
    match,
    queryType,
    complexity,
    bestScore,
    termCoverage: coverage,
    standaloneQuestion: isFollowUp ? standaloneQuestion : undefined,
    webSearchFailed: webAttempted && web.length === 0,
    latencyMs: latency,
    settings: describeSettings(settings),
    ...(evaluation && {
      confidence: evaluation.confidence,
      faithfulness: evaluation.faithfulness,
      coverage: evaluation.coverage,
      supported: evaluation.supported,
      parseFailed: evaluation.parse_failed,
      passed: evaluation.pass,
    }),
  };

  // The question itself is not logged: it may be private.
  console.log(
    "[Chat]",
    JSON.stringify({
      route,
      match,
      bestScore: round(bestScore),
      chunkScores: chunks.map((c) => round(c.similarity)),
      termCoverage: Number(coverage.toFixed(2)),
      followUp: isFollowUp,
      materialSearchFailed: Boolean(found.failed),
      webSearch: webAttempted ? (web.length > 0 ? "ok" : "failed") : "not needed",
      latencyMs: latency,
    }),
  );

  return { answer, sources, metadata };
};
