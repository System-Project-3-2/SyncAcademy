// SPDX-License-Identifier: MIT
/**
 * Web search for current or uncertain facts.
 *
 * Uses Tavily when WEB_SEARCH_API_KEY is set (full web, including news),
 * otherwise Wikipedia, which is free and needs no key.
 * Any failure returns [] so the chatbot can fall back to the model's knowledge.
 */
import { chunkText } from "../utils/chunkText.js";
import { cosineSimilarity } from "../utils/cosineSimilarity.js";
import { embedQuery, embedText } from "./embeddingServices.js";

const TIMEOUT_MS = Number(process.env.WEB_SEARCH_TIMEOUT_MS) || 6000;
const MAX_PAGES = 3;
const MAX_PASSAGES = 3;
const MAX_PASSAGES_PER_PAGE = 12;
const PASSAGE_CHARS = 500;
const MIN_PASSAGE_SCORE = 0.6;
const CACHE_MS = 10 * 60 * 1000;
const MAX_CACHED = 100;

const cache = new Map();

const fetchJson = async (url, options) => {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 429) throw new Error("rate limited");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const searchTavily = async (query) => {
  const data = await fetchJson("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.WEB_SEARCH_API_KEY}`,
    },
    body: JSON.stringify({ query, max_results: MAX_PAGES }),
  });
  return (data.results || []).map((r) => ({ title: r.title, url: r.url, text: r.content }));
};

// Wikipedia matches article text, so question words only pull in the wrong pages.
const toWikipediaQuery = (question) =>
  question
    .replace(
      /\b(?:who|what|when|where|which|how|many|much|is|are|was|were|did|does|do|won|the|a|an|of|in|latest|current|currently|newest|today|now)\b|[?!]/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim() || question;

const searchWikipedia = async (query) => {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: toWikipediaQuery(query),
    gsrlimit: MAX_PAGES,
    prop: "extracts|info",
    inprop: "url",
    exintro: 1,
    explaintext: 1,
    exlimit: MAX_PAGES,
  });
  const data = await fetchJson(`https://en.wikipedia.org/w/api.php?${params}`, {
    headers: { "User-Agent": "study-chatbot/1.0" },
  });
  if (data.error) throw new Error(data.error.code);
  return Object.values(data.query?.pages || {})
    .sort((a, b) => a.index - b.index)
    .map((page) => ({ title: page.title, url: page.fullurl, text: page.extract }));
};

/** Keep only the passages that are really about the question. */
const pickPassages = async (query, pages) => {
  const passages = pages
    .filter((page) => page.text && /^https?:\/\//.test(page.url || ""))
    .flatMap((page) =>
      chunkText(page.text.replace(/\s+/g, " ").trim(), PASSAGE_CHARS)
        .slice(0, MAX_PASSAGES_PER_PAGE)
        .map((text) => ({ title: page.title, url: page.url, text })),
    );
  const queryEmbedding = await embedQuery(query);
  const scored = await Promise.all(
    passages.map(async (p) => ({
      ...p,
      score: cosineSimilarity(queryEmbedding, await embedText(`${p.title}: ${p.text}`)),
    })),
  );
  return scored
    .filter((p) => p.score >= MIN_PASSAGE_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PASSAGES);
};

/** @returns {Promise<Array<{title: string, url: string, text: string, score: number}>>} */
export const searchWeb = async (query) => {
  const key = query.trim().toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.passages;

  try {
    const search = process.env.WEB_SEARCH_API_KEY ? searchTavily : searchWikipedia;
    const pages = await search(query);
    const passages = await pickPassages(query, pages);
    if (passages.length === 0) {
      console.warn(`[Chat] Web search found nothing relevant (${pages.length} pages)`);
    } else {
      if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
      cache.set(key, { at: Date.now(), passages });
    }
    return passages;
  } catch (error) {
    console.warn("[Chat] Web search failed:", error.message);
    return [];
  }
};
