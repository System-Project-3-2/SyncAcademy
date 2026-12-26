// SPDX-License-Identifier: MIT
import { aiSettings } from "../config/aiConfig.js";
import Material from "../models/materialModel.js";
import SearchHistory from "../models/searchHistoryModel.js";
import { retrieve } from "../services/retrieval/index.js";
import { sendError } from "../utils/aiErrors.js";
import { buildMaterialScope } from "../utils/courseAccess.js";
import { escapeRegex, parsePagination } from "../utils/validation.js";

const QUERY_RULES = {
  MIN_LENGTH: 3,
  MIN_MEANINGFUL_WORDS: 2,
  MAX_NON_ALNUM_RATIO: 0.45,
};

/**
 * Validate search query quality
 * Returns { valid: boolean, message?: string }
 */
const validateQuery = (query) => {
  const trimmed = query.trim();

  if (trimmed.length < QUERY_RULES.MIN_LENGTH) {
    return {
      valid: false,
      message: `Search query must be at least ${QUERY_RULES.MIN_LENGTH} characters long`,
    };
  }

  const words = trimmed.split(/\s+/).filter((w) => /[a-zA-Z]{2,}/.test(w));
  if (words.length < QUERY_RULES.MIN_MEANINGFUL_WORDS) {
    return {
      valid: false,
      message: "Please enter a meaningful query with at least two real words",
    };
  }

  const nonAlnumChars = (trimmed.match(/[^a-zA-Z0-9\s]/g) || []).length;
  const nonAlnumRatio = trimmed.length ? nonAlnumChars / trimmed.length : 1;
  if (nonAlnumRatio > QUERY_RULES.MAX_NON_ALNUM_RATIO) {
    return {
      valid: false,
      message:
        "Query appears invalid. Please use meaningful words related to your course materials.",
    };
  }

  const uniqueAlphaNum = new Set(trimmed.toLowerCase().replace(/[^a-z0-9]/g, "")).size;
  if (uniqueAlphaNum <= 2) {
    return {
      valid: false,
      message: "Query appears repetitive or nonsensical. Try a clearer question or topic.",
    };
  }

  return { valid: true };
};

/** One result per material, in the order of its best chunk. */
const groupByMaterial = (ranked, { minTopScore, maxChunks, maxMatchesPerMaterial, maxResults }) => {
  // If even the best match is weak, the question isn't about these materials.
  // Similarities are missing when the strategy only matches words (bm25).
  const similarities = ranked.map((chunk) => chunk.similarity).filter((value) => value !== null);
  const bestSimilarity = similarities.reduce((best, value) => Math.max(best, value), -1);
  if (similarities.length > 0 && bestSimilarity < minTopScore) return [];

  const materials = new Map();
  for (const chunk of ranked.slice(0, maxChunks)) {
    const relevance = chunk.similarity ?? chunk.overlap;
    if (!materials.has(chunk.materialId)) {
      materials.set(chunk.materialId, {
        materialId: chunk.materialId,
        title: chunk.title || chunk.courseTitle,
        courseTitle: chunk.courseTitle,
        courseNo: chunk.courseNo,
        course: chunk.courseNo,
        type: chunk.type,
        fileUrl: chunk.fileUrl,
        originalFileName: chunk.originalFileName,
        relevanceScore: relevance,
        matches: [],
      });
    }
    const material = materials.get(chunk.materialId);
    material.relevanceScore = Math.max(material.relevanceScore, relevance);
    if (material.matches.length < maxMatchesPerMaterial) material.matches.push(chunk.text);
  }
  return [...materials.values()].slice(0, maxResults);
};

export const semanticSearch = async (req, res) => {
  try {
    const { query, courseNo, type } = req.body;

    if (typeof query !== "string" || !query) {
      return res.status(400).json({ message: "Query is required" });
    }

    // Validate query quality
    const validation = validateQuery(query);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.message });
    }

    const { retrieval, search } = aiSettings();
    const { results: ranked } = await retrieve({
      queries: [query.trim()],
      materialScope: await buildMaterialScope(req.user, { courseNo, type }),
      strategy: retrieval.searchStrategy,
    });

    const results = groupByMaterial(ranked, search);

    // Save search to history (non-blocking, best-effort)
    try {
      const historyEntry = {
        user: req.user._id,
        query,
        resultsCount: results.length,
      };
      // Only include filters if values exist
      const filters = {};
      if (courseNo) filters.courseNo = courseNo;
      if (type) filters.type = type;
      if (Object.keys(filters).length > 0) historyEntry.filters = filters;

      await SearchHistory.create(historyEntry);
    } catch (historyError) {
      console.warn("[INFO] Search history save skipped:", historyError.message);
    }

    res.json(results);
  } catch (error) {
    sendError(res, error);
  }
};

/**
 * Get search history for the current user
 * @route GET /api/search/history
 */
export const getSearchHistory = async (req, res) => {
  try {
    const { limit } = parsePagination(req.query, { limit: 10, maxLimit: 100 });

    const history = await SearchHistory.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("query filters resultsCount createdAt");

    res.json(history);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Delete search history
 * @route DELETE /api/search/history
 */
export const clearSearchHistory = async (req, res) => {
  try {
    await SearchHistory.deleteMany({ user: req.user._id });
    res.json({ message: "Search history cleared" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get autocomplete suggestions based on existing materials
 * @route GET /api/search/suggestions
 */
export const getSearchSuggestions = async (req, res) => {
  try {
    const { q } = req.query;
    if (typeof q !== "string" || q.length < 2) {
      return res.json([]);
    }

    const regex = new RegExp(escapeRegex(q), "i");
    const scope = await buildMaterialScope(req.user);
    const inScope = (condition) => Material.find({ $and: [scope, condition] });

    // Search in material titles, course titles, and course numbers
    const [titleMatches, courseMatches, materialTitleMatches, recentSearches] = await Promise.all([
      inScope({ courseTitle: regex }).select("title courseTitle courseNo").limit(5).lean(),
      inScope({ courseNo: regex }).select("title courseTitle courseNo").limit(5).lean(),
      inScope({ title: regex }).select("title courseTitle courseNo").limit(5).lean(),
      SearchHistory.find({ user: req.user._id, query: regex })
        .sort({ createdAt: -1 })
        .limit(3)
        .select("query")
        .lean(),
    ]);

    // Deduplicate and format suggestions
    const suggestions = [];
    const seen = new Set();

    recentSearches.forEach((s) => {
      if (!seen.has(s.query.toLowerCase())) {
        seen.add(s.query.toLowerCase());
        suggestions.push({ text: s.query, type: "history" });
      }
    });

    titleMatches.forEach((m) => {
      if (!seen.has(m.courseTitle.toLowerCase())) {
        seen.add(m.courseTitle.toLowerCase());
        suggestions.push({ text: m.courseTitle, type: "material", courseNo: m.courseNo });
      }
    });

    materialTitleMatches.forEach((m) => {
      if (m.title && !seen.has(m.title.toLowerCase())) {
        seen.add(m.title.toLowerCase());
        suggestions.push({ text: m.title, type: "material", courseNo: m.courseNo });
      }
    });

    courseMatches.forEach((m) => {
      const key = `${m.courseNo} - ${m.courseTitle}`.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        suggestions.push({ text: `${m.courseNo} - ${m.courseTitle}`, type: "course" });
      }
    });

    res.json(suggestions.slice(0, 10));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
