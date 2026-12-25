// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import test, { afterEach, beforeEach } from "node:test";
import { rewriteFollowUp } from "../services/followUpRewriter.js";
import { searchWeb } from "../services/webSearchService.js";

const realFetch = globalThis.fetch;
let requests;

/** Texts about heaps are alike; everything else is unrelated. */
const embedding = (text) => (/heap/i.test(text) ? [1, 0] : [0, 1]);

const fakeNetwork = (routes) => {
  globalThis.fetch = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : undefined;
    requests.push({ url: String(url), body, headers: options.headers });
    const address = Object.keys(routes).find((prefix) => String(url).startsWith(prefix));
    if (address) return routes[address](body);
    if (String(url).startsWith("https://router.huggingface.co/"))
      return Response.json(embedding(body.inputs));
    throw new Error(`Tests must not call ${url}`);
  };
};

beforeEach((t) => {
  requests = [];
  t.mock.method(console, "warn", () => {});
  Object.assign(process.env, {
    EMBEDDING_PROVIDER: "huggingface",
    HUGGINGFACE_API_KEY: "test-key",
  });
  delete process.env.WEB_SEARCH_API_KEY;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.WEB_SEARCH_API_KEY;
});

const WIKIPEDIA = "https://en.wikipedia.org/";
const TAVILY = "https://api.tavily.com/search";

test("Wikipedia is searched without a key, and only relevant pages are kept", async () => {
  fakeNetwork({
    [WIKIPEDIA]: () =>
      Response.json({
        query: {
          pages: {
            1: {
              index: 2,
              title: "Cooking",
              fullurl: "https://en.wikipedia.org/wiki/Cooking",
              extract: "Food.",
            },
            2: {
              index: 1,
              title: "Heap",
              fullurl: "https://en.wikipedia.org/wiki/Heap",
              extract: "A heap is a tree.",
            },
          },
        },
      }),
  });
  const passages = await searchWeb("What is the newest heap?");
  assert.deepEqual(
    passages.map(({ title, url, text }) => ({ title, url, text })),
    [{ title: "Heap", url: "https://en.wikipedia.org/wiki/Heap", text: "A heap is a tree." }],
  );
  // Question words are left out of the search
  assert.equal(new URL(requests[0].url).searchParams.get("gsrsearch"), "heap");

  const before = requests.length;
  await searchWeb("what is the newest heap? ");
  assert.equal(requests.length, before, "the same question is answered from the cache");
});

test("Tavily is used when it has a key, and unsafe links are dropped", async () => {
  process.env.WEB_SEARCH_API_KEY = "tavily-key";
  fakeNetwork({
    [TAVILY]: () =>
      Response.json({
        results: [
          { title: "Heap news", url: "https://news.test/heap", content: "A faster heap." },
          { title: "Bad heap", url: "javascript:alert(1)", content: "A heap." },
        ],
      }),
  });
  const passages = await searchWeb("heap news today");
  assert.deepEqual(
    passages.map((p) => p.url),
    ["https://news.test/heap"],
  );
  assert.equal(requests[0].headers.Authorization, "Bearer tavily-key");
});

test("a failed web search gives no passages instead of an error", async () => {
  fakeNetwork({ [WIKIPEDIA]: () => new Response("", { status: 429 }) });
  assert.deepEqual(await searchWeb("heap when limited"), []);
  fakeNetwork({
    [WIKIPEDIA]: () => {
      throw new TypeError("fetch failed");
    },
  });
  assert.deepEqual(await searchWeb("heap when offline"), []);
});

const history = [
  { role: "user", content: "What is a heap?" },
  { role: "assistant", content: "A tree with the smallest key at the root." },
];

test("a follow-up is rewritten into a question of its own", async () => {
  fakeNetwork({
    "http://": () =>
      Response.json({ message: { content: '"What are the uses of a heap?"\nExtra text' } }),
  });
  assert.equal(
    await rewriteFollowUp("What are its uses?", history),
    "What are the uses of a heap?",
  );
  assert.match(requests[0].body.messages.at(-1).content, /Student: What is a heap\?/);
});

test("without the model, a follow-up is searched together with the previous question", async () => {
  fakeNetwork({
    "http://": () => {
      throw new TypeError("fetch failed");
    },
  });
  assert.equal(
    await rewriteFollowUp("What are its uses?", history),
    "What is a heap? What are its uses?",
  );
});
