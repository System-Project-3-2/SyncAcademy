// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chunkText } from "../utils/chunkText.js";
import { cosineSimilarity } from "../utils/cosineSimilarity.js";
import extractDocText from "../utils/docParser.js";
import { extractPdfPages } from "../utils/pdfParser.js";
import { parsePptxSlides } from "../utils/pptxParser.js";

const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

test("chunks end at sentences and respect the size", () => {
  const text = "One two three. Four five six! Seven eight nine? Ten.";
  assert.deepEqual(chunkText(text, 30), [
    "One two three. Four five six!",
    "Seven eight nine? Ten.",
  ]);
  assert.deepEqual(chunkText(text, 1000), [text]);
  assert.deepEqual(chunkText("", 30), []);
});

test("a sentence longer than a chunk is cut without losing text", () => {
  const long = "x".repeat(70);
  const chunks = chunkText(`Short one. ${long} End here.`, 30);
  assert.ok(chunks.every((chunk) => chunk.length <= 30));
  assert.equal(chunks.join("").replaceAll(" ", ""), `Shortone.${long}Endhere.`);
  assert.throws(() => chunkText("text", 0), /positive/);
});

test("cosine similarity compares direction, not length", () => {
  assert.equal(cosineSimilarity([1, 0], [5, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 3]), 0);
  assert.equal(cosineSimilarity([1, 0], [-2, 0]), -1);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
  assert.throws(() => cosineSimilarity([1], [1, 2]), /same length/);
  assert.throws(() => cosineSimilarity(null, [1]), /null/);
});

test("text is read from every page of a PDF, DOCX and PPTX", async () => {
  const pdf = (await extractPdfPages(fixture("heaps.pdf"))).join("\n");
  assert.match(pdf, /smallest key at the root/);
  assert.match(pdf, /fast priority queues/);

  const docx = await extractDocText(fixture("queues.docx"));
  assert.match(docx, /oldest element first/);
  assert.match(docx, /order their jobs/);

  const pptx = (await parsePptxSlides(fixture("stacks.pptx"))).join("\n");
  assert.match(pptx, /newest element first/);
  assert.match(pptx, /kept on a stack/);
});

test("a file that isn't what its name says is refused", async () => {
  await assert.rejects(extractPdfPages(fixture("queues.docx")));
  await assert.rejects(extractDocText(fixture("heaps.pdf")));
  await assert.rejects(parsePptxSlides(fixture("queues.docx")), /not a PowerPoint/);
});
