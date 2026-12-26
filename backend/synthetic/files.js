// SPDX-License-Identifier: MIT
/** Makes a real file from a synthetic material, so it can be opened and downloaded. */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { finished } from "node:stream/promises";
import PDFDocument from "pdfkit";
import { saveFile } from "../utils/fileStorage.js";

const PptxGenJS = createRequire(import.meta.url)("pptxgenjs");

const writePdf = async (filePath, { title, paragraphs }) => {
  const doc = new PDFDocument({ margin: 60, info: { Title: title } });
  const output = doc.pipe(fs.createWriteStream(filePath));
  doc.font("Helvetica-Bold").fontSize(18).text(title).moveDown();
  doc.font("Helvetica").fontSize(12);
  for (const paragraph of paragraphs) doc.text(paragraph, { lineGap: 3 }).moveDown();
  doc.end();
  await finished(output);
};

const writePptx = async (filePath, { title, paragraphs }) => {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.addSlide().addText(title, { x: 0.6, y: 2.5, w: 12, h: 1.5, fontSize: 32, bold: true });
  for (const paragraph of paragraphs) {
    pptx.addSlide().addText(paragraph, { x: 0.6, y: 0.6, w: 12, h: 6, fontSize: 18 });
  }
  await pptx.writeFile({ fileName: filePath });
};

/** @returns {Promise<string>} The address of the stored file */
export const storeMaterialFile = async (material) => {
  const isSlides = material.type === "Slides";
  const filePath = path.join(
    os.tmpdir(),
    `synthetic-${crypto.randomUUID()}${isSlides ? ".pptx" : ".pdf"}`,
  );
  try {
    await (isSlides ? writePptx : writePdf)(filePath, material);
    return await saveFile(filePath);
  } finally {
    fs.rmSync(filePath, { force: true });
  }
};
