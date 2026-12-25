// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import http from "node:http";
import test, { after, before } from "node:test";

let reply; // what the fake Ollama server does with the next request
const server = http.createServer((req, res) => reply(res));
let streamChat;

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${server.address().port}`;
  ({ streamChat } = await import("../services/ollamaService.js"));
});
after(() => server.close());

const ask = (options) => streamChat([{ role: "user", content: "Hi" }], options);
const line = (text) => `${JSON.stringify({ message: { content: text } })}\n`;

test("tokens are streamed, even when a line is split between packets", async () => {
  reply = (res) => {
    const second = line("world é");
    res.write(line("Hello ") + second.slice(0, 15));
    setTimeout(() => res.end(second.slice(15)), 20);
  };
  const tokens = [];
  assert.equal(await ask({ onToken: (t) => tokens.push(t) }), "Hello world é");
  assert.deepEqual(tokens, ["Hello ", "world é"]);
});

test("failures become messages the user can act on", async () => {
  const fail = (status, error) => (res) => {
    res.statusCode = status;
    res.end(JSON.stringify({ error }));
  };
  reply = fail(500, "llama runner process has terminated");
  await assert.rejects(ask(), { status: 503, message: /low on memory/ });
  reply = fail(404, "model not found");
  await assert.rejects(ask(), { status: 503, message: /ollama pull/ });
  reply = fail(429, "busy");
  await assert.rejects(ask(), { status: 503, message: /busy/ });
  reply = (res) => res.destroy();
  await assert.rejects(ask(), { status: 503, message: /offline/ });
});

test("a model that hangs is given up on", async () => {
  reply = (res) => res.write(line("Hello"));
  await assert.rejects(ask({ timeoutMs: 100 }), { status: 504, message: /too long/ });
});

test("generation stops when the user leaves", async () => {
  reply = (res) => res.write(line("Hello"));
  const leaving = new AbortController();
  await assert.rejects(ask({ signal: leaving.signal, onToken: () => leaving.abort() }), {
    name: "AbortError",
  });
});
