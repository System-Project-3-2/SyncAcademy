// SPDX-License-Identifier: MIT
/** Turns a material file into searchable chunks. Used by uploads and by the demo. */
import extractDocText from "../utils/docParser.js";
import { chunkPages } from "../utils/chunkPages.js";
import { extractPdfPages } from "../utils/pdfParser.js";
import { parsePptxSlides } from "../utils/pptxParser.js";
import { embedPassage } from "./embeddingServices.js";

const CHUNK_SIZE = 600;

const READERS = {
  ".pdf": async (file) => ({ pages: await extractPdfPages(file), pageType: "page" }),
  ".pptx": async (file) => ({ pages: await parsePptxSlides(file), pageType: "slide" }),
  // A Word file has no fixed pages: they depend on the program that shows it
  ".docx": async (file) => ({ pages: [await extractDocText(file)], pageType: null }),
};

export const isSupportedFile = (extension) => Object.hasOwn(READERS, extension);

/** @returns {Promise<{pages: string[], pageType: "page"|"slide"|null}>} */
export const readMaterialFile = (filePath, extension) => READERS[extension](filePath);

/** @returns {Promise<Array<object>>} MaterialChunk fields, without materialId */
export const createChunks = async ({ pages, pageType }) => {
  const chunks = [];
  for (const { text, position, page, pageEnd } of chunkPages(pages, CHUNK_SIZE)) {
    chunks.push({
      chunkText: text,
      position,
      ...(pageType && { page, pageEnd, pageType }),
      ...(await embedPassage(text)),
    });
  }
  return chunks;
};
