// SPDX-License-Identifier: MIT
import { DEFAULT_CHAT_MODEL, GENERATION } from "../config/aiConfig.js";
import { UserFacingError } from "../utils/aiErrors.js";

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || DEFAULT_CHAT_MODEL;

const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 180_000);
// How long the model stays in memory after a question; reloading it is slow.
const OLLAMA_KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE || "10m";

const normalizeModelName = (name = "") => name.toLowerCase().trim();

const modelMatches = (availableModel, requestedModel) => {
  const available = normalizeModelName(availableModel);
  const requested = normalizeModelName(requestedModel);
  if (!available || !requested) return false;
  if (available === requested) return true;
  return available.startsWith(`${requested}:`);
};

const fetchAvailableModels = async () => {
  const res = await fetch(`${OLLAMA_BASE_URL}/api/tags`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.models || []).map((m) => m.name).filter(Boolean);
};

const resolveModelName = async (requestedModel) => {
  const available = await fetchAvailableModels();
  const requested = requestedModel || OLLAMA_MODEL;
  const matched = available.find((name) => modelMatches(name, requested));
  return {
    model: matched || requested,
    available,
  };
};

/** An Ollama failure with a message that is safe and useful to show the user. */
export class ModelError extends UserFacingError {
  constructor(message, status, options) {
    super(message, status);
    this.name = "ModelError";
    this.cause = options?.cause;
  }
}

const toModelError = async (response, model) => {
  const detail = await response.text().catch(() => "");
  console.error(`Ollama error (${response.status}):`, detail.slice(0, 300));
  if (response.status === 404) {
    return new ModelError(
      `The AI model is not installed. Run 'ollama pull ${model}' and try again.`,
      503,
    );
  }
  if (response.status === 429 || response.status === 503) {
    return new ModelError("The AI model is busy. Please try again in a moment.", 503);
  }
  if (/terminated|memory|failed to allocate/i.test(detail)) {
    return new ModelError(
      "The AI model could not start, usually because the computer is low on memory. Close other apps and try again.",
      503,
    );
  }
  return new ModelError("The AI model returned an error. Please try again.", 502);
};

/** Yield each JSON object from Ollama's newline-delimited stream. */
async function* readJsonLines(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of body) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
  }
  if (buffer.trim()) yield JSON.parse(buffer);
}

/**
 * Send a conversation to the model and return the full reply.
 *
 * @param {Array<{role: string, content: string}>} messages
 * @param {object} [options]
 * @param {(text: string) => void} [options.onToken] - called with each piece as it is generated
 * @param {AbortSignal} [options.signal] - stops generation, e.g. when the user leaves
 */
export const streamChat = async (messages, options = {}) => {
  const model = options.model || OLLAMA_MODEL;
  const timeout = AbortSignal.timeout(options.timeoutMs || OLLAMA_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        keep_alive: OLLAMA_KEEP_ALIVE,
        options: {
          temperature: options.temperature ?? GENERATION.temperature,
          top_p: options.top_p ?? GENERATION.topP,
          num_predict: options.maxTokens ?? 384,
          num_ctx: GENERATION.contextTokens,
          repeat_penalty: GENERATION.repeatPenalty,
        },
      }),
    });
    if (!response.ok) throw await toModelError(response, model);

    let reply = "";
    for await (const part of readJsonLines(response.body)) {
      if (part.error)
        throw new ModelError("The AI model stopped unexpectedly. Please try again.", 502);
      const text = part.message?.content;
      if (!text) continue;
      reply += text;
      options.onToken?.(text);
    }
    return reply;
  } catch (error) {
    if (error instanceof ModelError || options.signal?.aborted) throw error;
    if (timeout.aborted) {
      throw new ModelError("The AI model took too long to answer. Please try again.", 504, {
        cause: error,
      });
    }
    throw new ModelError(
      "The AI model is offline. Start Ollama (or run 'ollama serve') and try again.",
      503,
      { cause: error },
    );
  }
};

/** One prompt in, one reply out. */
export const generateResponse = (prompt, options = {}) =>
  streamChat([{ role: "user", content: prompt }], { ...options, maxTokens: options.max_tokens });

/**
 *
 * @param {string} systemPrompt  - The system instruction (role + task description)
 * @param {string} userPrompt    - The user message (the actual content to evaluate)
 * @param {object} [options]     - Optional generation parameters
 * @returns {string}               Raw JSON string from the model
 */
export const generateChatJSON = async (systemPrompt, userPrompt, options = {}) => {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || OLLAMA_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const { model } = await resolveModelName(options.model || OLLAMA_MODEL);
    const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        format: "json", // ← enforces JSON-only output at the Ollama level
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        options: {
          temperature: options.temperature ?? 0.0,
          top_p: options.top_p ?? 0.9,
          num_predict: options.max_tokens ?? 200,
          num_ctx: options.num_ctx ?? 2048,
          repeat_penalty: 1.1,
        },
      }),
    });

    if (!response.ok) {
      throw await toModelError(response, model);
    }

    const data = await response.json();
    // /api/chat returns { message: { role, content }, ... }
    return data.message?.content ?? "";
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Ollama eval request timed out.");
    }
    console.error("generateChatJSON error:", error.message);
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Quick health-check: is Ollama reachable and is the model loaded?
 */
export const checkOllamaHealth = async () => {
  try {
    const res = await fetch(`${OLLAMA_BASE_URL}/api/tags`);
    if (!res.ok) return { healthy: false, error: "Ollama not reachable" };

    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    const modelLoaded = models.some((n) => modelMatches(n, OLLAMA_MODEL));

    return {
      healthy: true,
      model: OLLAMA_MODEL,
      modelLoaded,
      availableModels: models,
    };
  } catch (err) {
    return { healthy: false, error: err.message };
  }
};
