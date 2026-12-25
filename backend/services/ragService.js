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
import { NOT_SEARCHED_NOTICE, ROUTE_INSTRUCTIONS, STALE_NOTICE, SYSTEM_PROMPT } from "../config/tutorPrompt.js";
import { listMaterials, preloadChunks, retrieveChunks } from "./adaptiveRetriever.js";
import { asksAboutMaterialList, chooseRoute, extractKeyTerms, nameRoute, soundsUnsure } from "./answerRouter.js";
import { dependsOnHistory, rewriteFollowUp } from "./followUpRewriter.js";
import { streamChat } from "./ollamaService.js";
import { analyzeQuery } from "./queryAnalyzer.js";
import { runSelfEvaluation } from "./selfEvaluator.js";
import { searchWeb } from "./webSearchService.js";

const MAX_ANSWER_TOKENS = Number(process.env.RAG_MAX_ANSWER_TOKENS) || 350;
const MAX_CHUNKS_WITH_WEB = 2; // web passages need room in the prompt too
const MAX_HISTORY_CHARS = 300;
const MAX_LISTED_MATERIALS = 40;
const WARM_UP_INTERVAL_MS = 5 * 60 * 1000;
let lastWarmUp = 0;
const ENABLE_SELF_EVAL = String(process.env.RAG_ENABLE_SELF_EVAL).toLowerCase() === "true";

// ── Retrieval ─────────────────────────────────────────────────────────────────

/** Never throws: when the materials can't be searched the tutor can still answer. */
const searchMaterials = async (question, queries, materialScope) => {
  try {
    if (asksAboutMaterialList(question)) {
      const materials = await listMaterials(materialScope);
      if (materials.length > 0) {
        const lines = materials.map((m) => `${m.courseNo} ${m.courseTitle}${m.title ? `: ${m.title}` : ""}`);
        return { materialList: [...new Set(lines)].slice(0, MAX_LISTED_MATERIALS).join("\n") };
      }
    }
    if (extractKeyTerms(question).length === 0) return { chunks: [], bestScore: 0 }; // "Hello"
    return await retrieveChunks(queries, materialScope);
  } catch (error) {
    console.error("[Chat] Material search failed:", error.message);
    return { chunks: [], bestScore: 0, failed: true };
  }
};

// ── Sources ───────────────────────────────────────────────────────────────────

/** Give every material and web page one number, shared by all of its passages. */
const numberSources = (chunks, webPassages) => {
  const sources = new Map();
  const add = (key, source) => {
    if (!sources.has(key)) sources.set(key, source);
    return [...sources.keys()].indexOf(key) + 1;
  };
  const materials = chunks.map((c) => ({
    text: c.text,
    label: [c.courseNo, c.title || c.courseTitle].filter(Boolean).join(" - "),
    number: add(c.materialId, {
      kind: "material",
      title: c.title,
      courseTitle: c.courseTitle,
      courseNo: c.courseNo,
      type: c.type,
      fileUrl: c.fileUrl,
      relevance: c.score,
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
    .map((p) => `[${p.number}] ${p.label}: ${p.text}`.replace(/<\/?\s*(?:materials|web_results)\b[^>]*>/gi, ""))
    .join("\n\n");
  return `<${tag}>\n${body}\n</${tag}>\n\n`;
};

const buildMessages = ({ question, standaloneQuestion, history, route, materials, web, materialList }) => {
  const context = materialList
    ? `<materials>\n${materialList}\n</materials>\n\n`
    : asData("materials", materials) + asData("web_results", web);
  const instruction = materialList
    ? "The materials above are the full list of uploads. Answer from this list."
    : ROUTE_INSTRUCTIONS[route];
  const today = web.length > 0 ? `Today's date: ${new Date().toDateString()}\n` : "";
  const meaning = standaloneQuestion === question ? "" : `\n(Topic: ${standaloneQuestion})`;

  return [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((m) => ({ role: m.role, content: m.content.slice(0, MAX_HISTORY_CHARS) })),
    { role: "user", content: `${context}${today}${instruction}\n\nQuestion: ${question}${meaning}` },
  ];
};

// ── Answer clean-up ───────────────────────────────────────────────────────────

/** Remove prompt tags, source numbers that don't exist and links that weren't in the reference text. Code like a[10] is kept. */
export const removeInventedReferences = (answer, sourceCount, referenceText) => {
  const isKnown = (url) => referenceText.includes(url.replace(/[.,;:!?]+$/, ""));
  return answer
    .replace(/<\/?(?:materials|web_results)>\s?/gi, "")
    .replace(/(?<!\w)\[(\d{1,2})\](?!\()/g, (tag, n) => (Number(n) >= 1 && Number(n) <= sourceCount ? tag : ""))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (link, text, url) => (isKnown(url) ? link : text))
    .replace(/ ?(https?:\/\/[^\s)\]>"']+)/g, (match, url) => (isKnown(url) ? match : ""))
    .replace(/ +([.,;:!?])/g, "$1")
    .trim();
};

// ── Main ──────────────────────────────────────────────────────────────────────

/**
 * Load the model, the system prompt and the materials before the first question,
 * which would otherwise wait for all three. Never throws.
 */
export const warmUp = async () => {
  if (Date.now() - lastWarmUp < WARM_UP_INTERVAL_MS) return;
  lastWarmUp = Date.now();
  await Promise.allSettled([
    preloadChunks(),
    streamChat([{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: "Hi" }], { maxTokens: 1 }),
  ]);
};

/**
 * @param {object} params
 * @param {string} params.question
 * @param {Array<{role: string, content: string}>} [params.history] - earlier messages, oldest first
 * @param {object} params.materialScope - Material query limiting what this user may read
 * @param {(event: object) => void} [params.onEvent] - receives route, token and reset events
 * @param {AbortSignal} [params.signal]
 * @returns {Promise<{answer: string, sources: Array, metadata: object}>}
 */
export const answerQuestion = async ({ question, history = [], materialScope, onEvent = () => {}, signal }) => {
  // Checked here, because a failed search is otherwise tolerated
  if (!materialScope) throw new Error("materialScope is required");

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
  const found = await timed("retrieval", () => searchMaterials(standaloneQuestion, expandedQueries, materialScope));
  const { materialList, bestScore = 0 } = found;

  // 3. Route
  const decision = materialList
    ? { match: "strong", useWeb: false, coverage: 1 }
    : chooseRoute({ question: standaloneQuestion, chunks: found.chunks, bestScore });
  const { match, coverage } = decision;
  const chunks = match === "none" || materialList ? [] : found.chunks;

  // 4. Web
  let webAttempted = false;
  const findOnWeb = () => {
    webAttempted = true;
    return timed("webSearch", () => searchWeb(standaloneQuestion));
  };

  // 5. Answer
  let route;
  let references;
  const generate = async (webPassages) => {
    const hasWeb = webPassages.length > 0;
    route = nameRoute(match, hasWeb);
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
          ...references,
        }),
        {
          maxTokens: MAX_ANSWER_TOKENS,
          signal,
          onToken: (text) => {
            latency.firstToken ??= Date.now() - startedAt;
            onEvent({ type: "token", text });
          },
        }
      )
    );
    return notice + reply;
  };

  let answer = await generate(decision.useWeb ? await findOnWeb() : []);

  // The model said it doesn't know: try the web once before giving up.
  if (route === "general" && !webAttempted && soundsUnsure(answer)) {
    const webPassages = await findOnWeb();
    if (webPassages.length > 0) {
      onEvent({ type: "reset" });
      answer = await generate(webPassages);
    }
  }

  const { sources, materials, web } = references;
  const referenceText = [question, ...[...materials, ...web].map((p) => p.text), ...sources.map((s) => s.url || "")].join("\n");
  answer =
    removeInventedReferences(answer, sources.length, referenceText) ||
    "I was unable to generate a response. Please try rephrasing your question.";

  // Optional research scores. They are recorded only and never block an answer.
  const evaluation =
    ENABLE_SELF_EVAL && chunks.length > 0
      ? await timed("evaluation", () => runSelfEvaluation({ question: standaloneQuestion, answer, retrievedDocs: chunks }))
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
    ...(evaluation && {
      confidence: evaluation.confidence,
      faithfulness: evaluation.faithfulness,
      coverage: evaluation.coverage,
      supported: evaluation.supported,
      parseFailed: evaluation.parse_failed,
    }),
  };

  // The question itself is not logged: it may be private.
  console.log(
    "[Chat]",
    JSON.stringify({
      route,
      match,
      bestScore: Number(bestScore.toFixed(3)),
      chunkScores: chunks.map((c) => Number(c.score.toFixed(3))),
      termCoverage: Number(coverage.toFixed(2)),
      followUp: isFollowUp,
      materialSearchFailed: Boolean(found.failed),
      webSearch: webAttempted ? (web.length > 0 ? "ok" : "failed") : "not needed",
      latencyMs: latency,
    })
  );

  return { answer, sources, metadata };
};
