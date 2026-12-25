// Choose embedding provider: 'huggingface', 'ollama' or 'openai'.
// 'huggingface' and 'ollama' run the same model, so their embeddings are interchangeable.
// 'openai' is not compatible: switching to it means re-uploading every material.
const EMBEDDING_PROVIDER = process.env.EMBEDDING_PROVIDER || "huggingface";

// ============= OpenAI Embedding =============
import OpenAI from "openai";

// Created on first use: the constructor throws when OPENAI_API_KEY is missing,
// which would stop the server from starting even when OpenAI isn't used.
let openai;

const embedWithOpenAI = async (text) => {
  openai ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: text,
  });
  return response.data[0].embedding;
};

// ============= Hugging Face Embedding (FREE) =============
// Using BAAI/bge-small-en-v1.5 - optimized for embeddings via TEI
const HF_MODEL = "BAAI/bge-small-en-v1.5";

const embedWithHuggingFace = async (text) => {
  const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
  if (!HF_API_KEY) {
    throw new Error("HUGGINGFACE_API_KEY is not set in backend/.env");
  }
  
  // Use the Text Embeddings Inference (TEI) endpoint
  const response = await fetch(
    `https://router.huggingface.co/hf-inference/models/${HF_MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
        "x-wait-for-model": "true",
      },
      body: JSON.stringify({
        inputs: text,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Hugging Face API error: ${error}`);
  }

  const embedding = await response.json();
  
  // Handle nested array response - flatten if needed
  if (Array.isArray(embedding) && Array.isArray(embedding[0])) {
    return embedding[0];
  }
  
  return embedding;
};

// ============= Ollama Embedding (local, no API key) =============
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const OLLAMA_EMBEDDING_MODEL =
  process.env.OLLAMA_EMBEDDING_MODEL || "hf.co/CompendiumLabs/bge-small-en-v1.5-gguf:F16";

const embedWithOllama = async (text) => {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: OLLAMA_EMBEDDING_MODEL, input: text }),
  });

  if (!response.ok) {
    throw new Error(`Ollama embedding error: ${await response.text()}`);
  }

  const { embeddings } = await response.json();
  return embeddings[0];
};

// ============= Main Export =============
export const embedText = async (text) => {
  if (EMBEDDING_PROVIDER === "openai") {
    return embedWithOpenAI(text);
  } else if (EMBEDDING_PROVIDER === "ollama") {
    return embedWithOllama(text);
  } else {
    return embedWithHuggingFace(text);
  }
};

// ============= Chat Question Embedding (cached) =============
// bge models separate related from unrelated text better when questions (not
// passages) start with this instruction.
const QUERY_PREFIX =
  EMBEDDING_PROVIDER === "openai" ? "" : "Represent this sentence for searching relevant passages: ";
const MAX_CACHED_QUERIES = 500;
const queryCache = new Map(); // oldest entry first

export const embedQuery = async (question) => {
  const key = question.trim().toLowerCase();
  let embedding = queryCache.get(key);
  if (embedding) {
    queryCache.delete(key); // re-added below as the most recently used
  } else {
    embedding = await embedText(QUERY_PREFIX + question.trim());
  }
  queryCache.set(key, embedding);
  if (queryCache.size > MAX_CACHED_QUERIES) queryCache.delete(queryCache.keys().next().value);
  return embedding;
};
