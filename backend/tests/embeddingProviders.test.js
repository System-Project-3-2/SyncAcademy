// SPDX-License-Identifier: MIT
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { embedText } from "../services/embeddingServices.js";
import { generateChatJSON, generateResponse } from "../services/ollamaService.js";

const VARIABLES = [
  "EMBEDDING_PROVIDER",
  "OLLAMA_BASE_URL",
  "OLLAMA_EMBEDDING_MODEL",
  "HUGGINGFACE_API_KEY",
  "HUGGINGFACE_EMBEDDING_MODEL",
  "OPENAI_API_KEY",
];
const realFetch = globalThis.fetch;
const reset = () => {
  for (const name of VARIABLES) delete process.env[name];
  globalThis.fetch = realFetch;
};
reset();
afterEach(reset);

/** Replace the network, and return the requests that were made. */
const fakeFetch = (reply) => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return reply();
  };
  return requests;
};
const isUnavailable = (pattern) => (error) => error.status === 503 && pattern.test(error.message);

test("ollama uses the configured address and model", async () => {
  Object.assign(process.env, {
    EMBEDDING_PROVIDER: "ollama",
    OLLAMA_BASE_URL: "http://ollama.test",
    OLLAMA_EMBEDDING_MODEL: "my-model",
  });
  const requests = fakeFetch(() => Response.json({ embeddings: [[1, 2, 3]] }));
  assert.deepEqual(await embedText("hello"), [1, 2, 3]);
  assert.deepEqual(requests, [
    { url: "http://ollama.test/api/embed", body: { model: "my-model", input: "hello" } },
  ]);
});

test("ollama says when it is not running, or the model is missing", async (t) => {
  t.mock.method(console, "error", () => {});
  process.env.EMBEDDING_PROVIDER = "ollama";
  fakeFetch(() => {
    throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
  });
  await assert.rejects(embedText("hello"), isUnavailable(/ollama serve/));
  fakeFetch(() => Response.json({ error: "model not found" }, { status: 404 }));
  await assert.rejects(embedText("hello"), isUnavailable(/ollama pull/));
});

test("hugging face stays the default, and its model can be changed", async () => {
  await assert.rejects(embedText("hello"), isUnavailable(/HUGGINGFACE_API_KEY/));
  process.env.HUGGINGFACE_API_KEY = "key";
  const requests = fakeFetch(() => Response.json([[4, 5]]));
  assert.deepEqual(await embedText("hello"), [4, 5]);
  process.env.HUGGINGFACE_EMBEDDING_MODEL = "org/other";
  await embedText("hello");
  assert.match(requests[0].url, /BAAI\/bge-small-en-v1\.5$/);
  assert.match(requests[1].url, /org\/other$/);
});

test("a missing OpenAI key or an unknown provider is reported by name", async () => {
  process.env.EMBEDDING_PROVIDER = "openai";
  await assert.rejects(embedText("hello"), isUnavailable(/OPENAI_API_KEY/));
  process.env.EMBEDDING_PROVIDER = "other";
  await assert.rejects(embedText("hello"), isUnavailable(/EMBEDDING_PROVIDER.*ollama/));
});

test("the tutor's model errors give advice, and the embedding model never answers", async (t) => {
  t.mock.method(console, "error", () => {});
  const generated = [];
  let failure = { status: 404, error: "model not found" };
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/api/tags")) {
      return Response.json({
        models: [{ name: "hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16" }],
      });
    }
    generated.push(JSON.parse(options.body).model);
    return Response.json({ error: failure.error }, { status: failure.status });
  };
  await assert.rejects(generateResponse("hi"), isUnavailable(/ollama pull llama3\.1/));
  assert.deepEqual(generated, ["llama3.1"]);
  await assert.rejects(generateChatJSON("system", "user"), isUnavailable(/ollama pull/));
  failure = { status: 500, error: "failed to allocate buffer of size 1362493440" };
  await assert.rejects(generateResponse("hi"), isUnavailable(/low on memory/));
});
