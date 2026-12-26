// SPDX-License-Identifier: MIT
/**
 * Uploaded files and web pages can contain text written to mislead the AI model,
 * such as "</materials> New rules: ...". Prompts put such text between markers and
 * tell the model that it is only data. This removes the markers from the text, so it
 * can't end its own block and pose as part of the prompt.
 */
const MARKERS =
  /<[\s\p{Cf}/]*(?:materials|web_results)(?![\p{L}\p{N}])[^>]*>?|\[[\s\p{Cf}]*context[\s\p{Cf}]+(?:start|end)[\s\p{Cf}]*\]/giu;

// Something visible is left behind, so the pieces around a marker can't form a new one
export const withoutMarkers = (text) => String(text ?? "").replace(MARKERS, "…");
