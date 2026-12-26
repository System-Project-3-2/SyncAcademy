// SPDX-License-Identifier: MIT
import fs from "node:fs/promises";
import path from "node:path";
import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";

const parseXml = (xml) => new DOMParser().parseFromString(xml, "text/xml");
const elements = (node, name) => Array.from(node.getElementsByTagName(name));

const readXml = async (zip, name) => {
  const file = zip.file(name);
  return file ? parseXml(await file.async("string")) : null;
};

/** The files that a part of the presentation refers to, by relationship ID. */
const readLinks = async (zip, name) => {
  const { dir, base } = path.posix.parse(name);
  const xml = await readXml(zip, `${dir}/_rels/${base}.rels`);
  if (!xml) return [];
  return elements(xml, "Relationship").map((link) => {
    const target = link.getAttribute("Target") || "";
    return {
      id: link.getAttribute("Id"),
      type: link.getAttribute("Type") || "",
      file: target.startsWith("/") ? target.slice(1) : path.posix.join(dir, target),
    };
  });
};

/** One line per paragraph. */
const readParagraphs = async (zip, name) => {
  const xml = await readXml(zip, name);
  if (!xml) return "";
  return elements(xml, "a:p")
    .map((paragraph) =>
      elements(paragraph, "a:t")
        .map((run) => run.textContent)
        .join(""),
    )
    .filter((line) => line.trim())
    .join("\n");
};

/**
 * Read the text of a PowerPoint file, slide by slide.
 * @param {string} filePath
 * @returns {Promise<string[]>} text of each slide with its notes, in presentation order
 */
export const parsePptxSlides = async (filePath) => {
  const zip = await JSZip.loadAsync(await fs.readFile(filePath));
  const main = "ppt/presentation.xml";
  const presentation = await readXml(zip, main);
  if (!presentation) throw new Error("This is not a PowerPoint file");

  const files = new Map((await readLinks(zip, main)).map((link) => [link.id, link.file]));
  const slides = [];
  for (const slide of elements(presentation, "p:sldId")) {
    const file = files.get(slide.getAttribute("r:id"));
    if (!file) continue;
    const notes = (await readLinks(zip, file)).find((link) => link.type.endsWith("/notesSlide"));
    const parts = [
      await readParagraphs(zip, file),
      notes ? await readParagraphs(zip, notes.file) : "",
    ];
    slides.push(parts.filter(Boolean).join("\n"));
  }
  return slides;
};
