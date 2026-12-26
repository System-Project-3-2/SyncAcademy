// SPDX-License-Identifier: MIT
import { chunkText } from "./chunkText.js";

const visibleLength = (text) => text.replace(/\s+/g, "").length;

/**
 * Cut a document into chunks and note the pages (or slides) each one comes from.
 * A chunk may continue onto the next page, so that sentences stay whole.
 *
 * @param {string[]} pages - text of each page, in order
 * @param {number} chunkSize
 * @returns {Array<{text: string, position: number, page: number, pageEnd: number}>}
 */
export const chunkPages = (pages, chunkSize) => {
  // chunkText() changes only white space, so counting the other characters shows
  // on which page each chunk starts and ends
  const pageEnds = [];
  let total = 0;
  for (const page of pages) pageEnds.push((total += visibleLength(page)));
  const pageOf = (character) => pageEnds.findIndex((end) => character < end) + 1;

  let start = 0;
  return chunkText(pages.join("\n").trim(), chunkSize)
    .filter((text) => text.trim())
    .map((text, position) => {
      const end = start + visibleLength(text);
      const chunk = { text, position, page: pageOf(start), pageEnd: pageOf(end - 1) };
      start = end;
      return chunk;
    });
};
