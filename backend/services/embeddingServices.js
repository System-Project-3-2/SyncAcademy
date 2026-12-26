// SPDX-License-Identifier: MIT
/**
 * Turns text into vectors for search and the tutor.
 *
 * EMBEDDING_PROVIDER chooses where that happens:
 *   ollama       local, no account needed
 *   huggingface  hosted, needs HUGGINGFACE_API_KEY
 *   openai       hosted, needs OPENAI_API_KEY
 *
 * Vectors from different models can't be compared, so each chunk records its model.
 * After changing the provider or the model, run: npm run chunks:reembed
 */
import OpenAI from "openai";
import { DEFAULT_EMBEDDING_MODELS } from "../config/aiConfig.js";
import { UserFacingError } from "../utils/aiErrors.js";

const unavailable = (reason) => new UserFacingError(`AI search is unavailable: ${reason}`, 503);

const requireKey = (name, provider) => {
  if (!process.env[name]) {
    throw unavailable(`EMBEDDING_PROVIDER is "${provider}", but ${name} is not set on the server.`);
  }
  return process.env[name];
};

const send = async (provider, url, options) => {
  try {
    return await fetch(url, options);
  } catch (error) {
    console.error(
      `[Embeddings] ${provider} is unreachable:`,
      error.cause?.message || error.message,
    );
    throw unavailable(
      provider === "Ollama"
        ? "Ollama is not running. Start it with 'ollama serve' and try again."
        : `${provider} could not be reached. Please try again later.`,
    );
  }
};

// Created on first use: the constructor throws when OPENAI_API_KEY is missing,
// which would stop the server from starting even when OpenAI isn't used.
let openai;

const PROVIDERS = {
  ollama: {
    modelVariable: "OLLAMA_EMBEDDING_MODEL",
    embed: async (text, model) => {
      const baseUrl = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
      const response = await send("Ollama", `${baseUrl}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: text }),
      });
      if (response.status === 404) {
        throw unavailable(
          `the embedding model is not installed. Run 'ollama pull ${model}' and try again.`,
        );
      }
      if (!response.ok) throw new Error(`Ollama embedding error: ${await response.text()}`);
      return (await response.json()).embeddings[0];
    },
  },

  huggingface: {
    modelVariable: "HUGGINGFACE_EMBEDDING_MODEL",
    embed: async (text, model) => {
      const key = requireKey("HUGGINGFACE_API_KEY", "huggingface");
      const response = await send(
        "Hugging Face",
        `https://router.huggingface.co/hf-inference/models/${model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            "x-wait-for-model": "true",
          },
          body: JSON.stringify({ inputs: text }),
        },
      );
      if (!response.ok) throw new Error(`Hugging Face API error: ${await response.text()}`);
      const embedding = await response.json();
      // Some models return the vector inside another array
      return Array.isArray(embedding?.[0]) ? embedding[0] : embedding;
    },
  },

  openai: {
    modelVariable: "OPENAI_EMBEDDING_MODEL",
    embed: async (text, model) => {
      openai ??= new OpenAI({ apiKey: requireKey("OPENAI_API_KEY", "openai") });
      const response = await openai.embeddings.create({ model, input: text });
      return response.data[0].embedding;
    },
  },
};

export const EMBEDDING_PROVIDERS = Object.keys(PROVIDERS);

// The same published weights in another file format, so their vectors can be compared
const SAME_MODEL = {
  [DEFAULT_EMBEDDING_MODELS.ollama]: DEFAULT_EMBEDDING_MODELS.huggingface,
};

/** The provider and model in use. Read each time, so tests can change them. */
export const embeddingConfig = () => {
  const name = (process.env.EMBEDDING_PROVIDER || "huggingface").trim().toLowerCase();
  const provider = PROVIDERS[name];
  if (!provider) {
    throw unavailable(
      `EMBEDDING_PROVIDER is "${name}", but it must be one of: ${EMBEDDING_PROVIDERS.join(", ")}.`,
    );
  }
  const model = process.env[provider.modelVariable] || DEFAULT_EMBEDDING_MODELS[name];
  return {
    provider: name,
    model,
    vectorModel: SAME_MODEL[model] || model, // recorded with each chunk
    embed: provider.embed,
  };
};

export const embedText = async (text) => {
  const { embed, model } = embeddingConfig();
  return embed(text, model);
};

/** Embed text that will be searched, with what is needed to compare it later. */
export const embedPassage = async (text) => {
  const { vectorModel } = embeddingConfig();
  const embedding = await embedText(text);
  return { embedding, embeddingModel: vectorModel, embeddingDimension: embedding.length };
};

// ── Questions (cached) ─────────────────────────────────────────────────

// bge models separate related from unrelated text better when questions (not
// passages) start with this instruction.
const BGE_QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";
const MAX_CACHED_QUERIES = 500;
const queryCache = new Map(); // oldest entry first

export const embedQuery = async (question) => {
  const { model } = embeddingConfig();
  const text = question.trim();
  const key = `${model}|${text.toLowerCase()}`;
  let embedding = queryCache.get(key);
  if (embedding) {
    queryCache.delete(key); // re-added below as the most recently used
  } else {
    embedding = await embedText(/bge/i.test(model) ? BGE_QUERY_PREFIX + text : text);
  }
  queryCache.set(key, embedding);
  if (queryCache.size > MAX_CACHED_QUERIES) queryCache.delete(queryCache.keys().next().value);
  return embedding;
};
