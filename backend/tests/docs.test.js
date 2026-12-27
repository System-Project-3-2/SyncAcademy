// SPDX-License-Identifier: MIT
/** Links, commands and settings named in the documentation must exist. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
// A record of the past, which is not kept up to date
const HISTORICAL = path.join("docs", "course-report");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

const listMarkdown = (folder, depth = 0) =>
  fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isFile()) return entry.name.endsWith(".md") ? [file] : [];
    const isSkipped = entry.name === "node_modules" || /^\.(?!github$)/.test(entry.name);
    return entry.isDirectory() && !isSkipped && depth < 3 ? listMarkdown(file, depth + 1) : [];
  });

const documents = listMarkdown(".").filter((file) => !file.startsWith(HISTORICAL));

const withoutCode = (text) => text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

/** The addresses GitHub gives to the headings of a page. */
const anchorsOf = (file) =>
  new Set(
    read(file)
      .replace(/```[\s\S]*?```/g, "")
      .split("\n")
      .filter((line) => /^#{1,6} /.test(line))
      .map((line) =>
        line
          .replace(/^#+ /, "")
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s_-]/gu, "")
          .replace(/\s/g, "-"),
      ),
  );

test("links between documents lead to a file and heading that exist", () => {
  assert.ok(documents.length > 10);
  const broken = [];
  for (const file of documents) {
    for (const [, target] of withoutCode(read(file)).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?|mailto):/.test(target)) continue;
      const [name, anchor] = target.split("#");
      const linked = name ? path.join(path.dirname(file), decodeURI(name)) : file;
      const exists = fs.existsSync(path.join(ROOT, linked));
      const isFound =
        exists && (!anchor || !linked.endsWith(".md") || anchorsOf(linked).has(anchor));
      if (!isFound) broken.push(`${file}: ${target}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("every npm command in the documentation exists", () => {
  const scripts = Object.fromEntries(
    [".", "backend", "frontend", "evaluation"].map((folder) => [
      folder,
      new Set(Object.keys(JSON.parse(read(path.join(folder, "package.json"))).scripts)),
    ]),
  );
  const missing = [];
  for (const file of documents) {
    for (const [command, folder, name] of read(file).matchAll(
      /npm (?:--prefix (\w+) )?run (?:-s )?([\w:-]+)/g,
    )) {
      const places = folder ? [folder] : Object.keys(scripts);
      if (!places.some((place) => scripts[place]?.has(name))) missing.push(`${file}: ${command}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("settings in the installation guide are in .env.example or belong to Docker or the website", () => {
  const known =
    read("backend/.env.example") + read("docker-compose.yml") + read(".github/workflows/ci.yml");
  const website = fs
    .readdirSync(path.join(ROOT, "frontend/src/services"))
    .map((name) => read(`frontend/src/services/${name}`))
    .join("");
  const names = read("docs/INSTALL.md").match(/`[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+`/g) || [];
  const unknown = [...new Set(names)].filter(
    (name) => !(known + website).includes(name.slice(1, -1)),
  );
  assert.ok(names.length > 20);
  assert.deepEqual(unknown, []);
});
