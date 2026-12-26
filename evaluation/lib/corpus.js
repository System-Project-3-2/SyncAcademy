// SPDX-License-Identifier: MIT
/** The evaluation book, cut into passages by the same code as an uploaded material. */
import fs from "node:fs";
import { readMaterialFile } from "../../backend/services/materialChunks.js";
import { chunkPages } from "../../backend/utils/chunkPages.js";
import { inEvaluation, readJson, sha256 } from "./files.js";

const CHUNK_SIZE = 600; // as in backend/services/materialChunks.js

/** @returns {Promise<Array<{id, material, text, position, page, pageEnd}>>} */
export const loadPassages = async () => {
  const corpus = readJson("corpus", "corpus.json");
  const file = inEvaluation("corpus", corpus.file);
  if (sha256(fs.readFileSync(file)) !== corpus.sha256)
    throw new Error(`${corpus.file} is not the file described in corpus.json`);

  const { pages } = await readMaterialFile(file, ".pdf");
  return corpus.chapters.flatMap((chapter, index) => {
    const material = {
      _id: chapter.id,
      title: `${index + 1}. ${chapter.title}`,
      courseTitle: corpus.courseTitle,
      courseNo: corpus.courseNo,
      type: "Textbook",
    };
    return chunkPages(pages.slice(chapter.firstPage - 1, chapter.lastPage), CHUNK_SIZE).map(
      (chunk) => ({
        ...chunk,
        id: `${chapter.id}-${String(chunk.position).padStart(3, "0")}`,
        material,
        page: chunk.page + chapter.firstPage - 1,
        pageEnd: chunk.pageEnd + chapter.firstPage - 1,
      }),
    );
  });
};
