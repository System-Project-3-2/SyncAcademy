// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkEnvironment } from "../config/env.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const VALID = {
  MONGO_URI: "mongodb://127.0.0.1:27017/x",
  JWT_SECRET: "a-secret-that-is-long-enough",
  EMBEDDING_PROVIDER: "ollama",
  EMAIL_USER: "a@example.com",
  EMAIL_PASS: "pass",
};
const check = (changes) => checkEnvironment({ ...VALID, ...changes });

test("a complete environment has no errors or warnings", () => {
  assert.deepEqual(check({}), { errors: [], warnings: [] });
});

test("missing required variables are named", () => {
  const { errors } = check({ MONGO_URI: "", JWT_SECRET: undefined });
  assert.equal(errors.length, 2);
  assert.match(errors[0], /MONGO_URI/);
  assert.match(errors[1], /JWT_SECRET/);
});

test("invalid values are named, and never printed", () => {
  const invalid = {
    PORT: "abc",
    MONGO_URI: "secret-host",
    OLLAMA_BASE_URL: "localhost:11434",
    RAG_ENABLE_SELF_EVAL: "yes",
    SEARCH_MIN_TOP_SCORE: "1.5",
    EMBEDDING_PROVIDER: "olama",
    STORAGE_PROVIDER: "s3",
    CORS_ORIGINS: "https://a.example,b",
  };
  for (const [name, value] of Object.entries(invalid)) {
    const { errors } = check({ [name]: value });
    assert.equal(errors.length, 1, name);
    assert.ok(errors[0].startsWith(name), errors[0]);
    assert.ok(!errors[0].includes(value), name);
  }
});

test("partial Cloudinary settings are an error, unless local storage is chosen", () => {
  const partial = { CLOUDINARY_CLOUD_NAME: "demo" };
  assert.match(check(partial).errors[0], /CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET/);
  assert.deepEqual(check({ ...partial, STORAGE_PROVIDER: "local" }).errors, []);
});

test("the example secret only works outside production", () => {
  const JWT_SECRET = "replace-with-a-long-random-secret";
  assert.equal(check({ JWT_SECRET }).errors.length, 0);
  assert.match(check({ JWT_SECRET, NODE_ENV: "production" }).errors[0], /JWT_SECRET/);
});

test("a hosted embedding provider without its key gives a warning", () => {
  assert.match(check({ EMBEDDING_PROVIDER: "" }).warnings[0], /HUGGINGFACE_API_KEY/);
  assert.match(check({ EMBEDDING_PROVIDER: "openai" }).warnings[0], /OPENAI_API_KEY/);
});

const sourceFiles = (folder, extension) =>
  fs
    .readdirSync(path.join(ROOT, folder), { recursive: true })
    .map((file) => path.join(ROOT, folder, file))
    .filter(
      (file) =>
        extension.test(file) &&
        !/[\\/](node_modules|build|uploads|storage|coverage)[\\/]/.test(file),
    );

const listedIn = (example) =>
  new Set(
    fs
      .readFileSync(path.join(ROOT, example), "utf8")
      .match(/^(# )?[A-Z][A-Z0-9_]+(?==)/gm)
      .map((s) => s.replace("# ", "")),
  );

test("every variable the code reads is listed in an .env.example", () => {
  const areas = [
    { folder: "backend", example: "backend/.env.example", provided: [] },
    // Set by the build tool itself
    {
      folder: "frontend/src",
      example: "frontend/.env.example",
      provided: ["PUBLIC_URL", "NODE_ENV"],
    },
  ];
  for (const { folder, example, provided } of areas) {
    const listed = listedIn(example);
    for (const file of sourceFiles(folder, /\.js$/)) {
      const text = fs.readFileSync(file, "utf8");
      for (const [, name] of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) {
        assert.ok(
          listed.has(name) || provided.includes(name),
          `${name} (${path.relative(ROOT, file)}) is not in ${example}`,
        );
      }
    }
  }
});

test("every variable that is checked is also listed", () => {
  const listed = listedIn("backend/.env.example");
  const source = fs.readFileSync(path.join(ROOT, "backend/config/env.js"), "utf8");
  for (const [, name] of source.matchAll(/^ {2}([A-Z][A-Z0-9_]+):/gm))
    assert.ok(listed.has(name), name);
});

test("every source file names its licence", () => {
  const files = [
    ...sourceFiles("backend", /\.(js|py)$/),
    ...sourceFiles("frontend/src", /\.(js|css)$/),
  ];
  const missing = files.filter(
    (file) => !fs.readFileSync(file, "utf8").slice(0, 300).includes("SPDX-License-Identifier: MIT"),
  );
  assert.deepEqual(
    missing.map((file) => path.relative(ROOT, file)),
    [],
  );
});
