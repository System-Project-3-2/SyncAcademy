// SPDX-License-Identifier: MIT
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const inEvaluation = (...parts) =>
  path.join(fileURLToPath(new URL("..", import.meta.url)), ...parts);

export const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

export const readJson = (...parts) => JSON.parse(fs.readFileSync(inEvaluation(...parts), "utf8"));

export const writeFile = (file, text) => {
  fs.mkdirSync(path.dirname(inEvaluation(file)), { recursive: true });
  fs.writeFileSync(inEvaluation(file), text);
};

/** One JSON object per line. A missing file is empty. */
export const readJsonLines = (...parts) => {
  const file = inEvaluation(...parts);
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
};

export const appendJsonLine = (file, value) =>
  fs.appendFileSync(inEvaluation(file), `${JSON.stringify(value)}\n`);

export const loadQuestions = () => readJson("questions.json");
