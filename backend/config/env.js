// SPDX-License-Identifier: MIT
/**
 * Checks the environment variables when the server starts, so a wrong setting is
 * reported by name instead of failing later inside a request.
 */
import { EMBEDDING_PROVIDERS } from "../services/embeddingServices.js";
import { STRATEGY_NAMES } from "../services/retrieval/strategies.js";
import { CLOUDINARY_VARIABLES, storageProvider } from "../utils/fileStorage.js";

const EXAMPLE_SECRETS = [
  "replace-with-a-long-random-secret",
  "local-demo-secret-not-for-production",
];
const MIN_SECRET_LENGTH = 16;

const number = ({ min = 0, max = Infinity, integer = false } = {}) => {
  const range = max === Infinity ? `${min} or more` : `between ${min} and ${max}`;
  return {
    expected: `${integer ? "a whole number" : "a number"}, ${range}`,
    isValid: (value) => {
      const parsed = Number(value);
      return (
        Number.isFinite(parsed) &&
        parsed >= min &&
        parsed <= max &&
        (!integer || Number.isInteger(parsed))
      );
    },
  };
};
const matching = (pattern, expected) => ({ expected, isValid: (value) => pattern.test(value) });
const oneOf = (...options) => ({
  expected: `one of: ${options.join(", ")}`,
  isValid: (value) => options.includes(value.toLowerCase()),
});
const isWebAddress = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const share = number({ max: 1 });
const count = number({ min: 1, integer: true });
const boolean = oneOf("true", "false");
const webAddress = {
  expected: "an address starting with http:// or https://",
  isValid: isWebAddress,
};

/** Format of each variable that has one. A variable that is empty or missing is skipped. */
const FORMATS = {
  MONGO_URI: matching(
    /^mongodb(\+srv)?:\/\/.+/,
    "an address starting with mongodb:// or mongodb+srv://",
  ),
  PORT: number({ min: 1, max: 65535, integer: true }),
  JWT_EXPIRES_IN: matching(/^\d+(\.\d+)?\s?[a-z]*$/i, "a duration such as 1h or 7d"),
  JSON_BODY_LIMIT: matching(/^\d+(\.\d+)?\s?(b|kb|mb|gb)?$/i, "a size such as 1mb"),
  TRUST_PROXY_HOPS: number({ integer: true }),
  ALLOW_TEST_EMAILS: boolean,
  FRONTEND_URL: webAddress,
  API_PUBLIC_URL: webAddress,
  CORS_ORIGINS: {
    expected: "addresses starting with http:// or https://, separated by commas",
    isValid: (value) =>
      value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .every(isWebAddress),
  },
  STORAGE_PROVIDER: oneOf("local", "cloudinary"),
  FILE_LINK_LIFETIME_SECONDS: count,
  EMBEDDING_PROVIDER: oneOf(...EMBEDDING_PROVIDERS),
  OLLAMA_BASE_URL: webAddress,
  OLLAMA_TIMEOUT_MS: count,
  KT_MODEL_SERVICE_URL: webAddress,
  KT_MODEL_SERVICE_TIMEOUT_MS: count,
  KT_RULE_SMOOTHING_ALPHA: share,
  KT_MASTERY_SMOOTHING_ALPHA: share,
  TOPIC_TAG_LOW_CONFIDENCE: share,
  ENFORCE_QUIZ_TOPIC_TAGS_ON_PUBLISH: boolean,
  SEARCH_RETRIEVAL_STRATEGY: oneOf(...STRATEGY_NAMES),
  RAG_RETRIEVAL_STRATEGY: oneOf(...STRATEGY_NAMES),
  RAG_ANSWER_SCOPE: oneOf("open", "materials"),
  SEARCH_MIN_SIMILARITY_THRESHOLD: share,
  SEARCH_MIN_HYBRID_THRESHOLD: share,
  SEARCH_MIN_TOKEN_OVERLAP_RATIO: share,
  SEARCH_MIN_SHORT_QUERY_TOKEN_OVERLAP_RATIO: share,
  SEARCH_SHORT_QUERY_TOKEN_LIMIT: number({ integer: true }),
  SEARCH_MIN_TOP_SCORE: share,
  RAG_STRONG_SCORE: share,
  RAG_PARTIAL_SCORE: share,
  RAG_STRONG_TERM_COVERAGE: share,
  RAG_MAX_CHUNKS: count,
  RAG_MAX_ANSWER_TOKENS: count,
  RAG_ENABLE_SELF_EVAL: boolean,
  WEB_SEARCH_TIMEOUT_MS: count,
};

/**
 * @param {Record<string, string|undefined>} env
 * @returns {{errors: string[], warnings: string[]}} Errors stop the server. Warnings
 *   name an optional feature that won't work.
 */
export const checkEnvironment = (env = process.env) => {
  const errors = [];
  const warnings = [];
  const isProduction = env.NODE_ENV === "production";

  for (const name of ["MONGO_URI", "JWT_SECRET"]) {
    if (!env[name]?.trim()) errors.push(`${name} is missing.`);
  }
  // Values stay out of the message, because an address can contain a password
  for (const [name, { expected, isValid }] of Object.entries(FORMATS)) {
    const value = env[name]?.trim();
    if (value && !isValid(value)) errors.push(`${name} is invalid. Expected ${expected}.`);
  }

  if (EXAMPLE_SECRETS.includes(env.JWT_SECRET)) {
    const message =
      "JWT_SECRET still has its example value. Anyone who knows it can sign in as any user.";
    (isProduction ? errors : warnings).push(message);
  } else if (env.JWT_SECRET && env.JWT_SECRET.length < MIN_SECRET_LENGTH) {
    warnings.push(`JWT_SECRET is short. Use at least ${MIN_SECRET_LENGTH} random characters.`);
  }

  if (storageProvider(env) === "cloudinary") {
    const missing = CLOUDINARY_VARIABLES.filter((name) => !env[name]);
    if (missing.length) {
      errors.push(
        `Files are set to be stored on Cloudinary, but ${missing.join(", ")} is missing. Set STORAGE_PROVIDER=local to keep files on this server.`,
      );
    }
  } else if (isProduction && !env.STORAGE_PROVIDER) {
    warnings.push(
      "Uploaded files are kept on this server's disk. Some hosts erase it on every restart. Set STORAGE_PROVIDER to confirm your choice.",
    );
  }

  const embeddings = (env.EMBEDDING_PROVIDER || "huggingface").trim().toLowerCase();
  const key = { huggingface: "HUGGINGFACE_API_KEY", openai: "OPENAI_API_KEY" }[embeddings];
  if (key && !env[key]) {
    warnings.push(
      `${key} is missing, so search, the tutor and material uploads won't work. Add it, or set EMBEDDING_PROVIDER=ollama to run without an account.`,
    );
  }

  if (!env.EMAIL_USER || !env.EMAIL_PASS) {
    warnings.push(
      isProduction
        ? "EMAIL_USER or EMAIL_PASS is missing. No email is sent, so new accounts can't be verified."
        : "EMAIL_USER or EMAIL_PASS is missing. No email is sent. Verification codes are printed here instead.",
    );
  }
  if (isProduction && !env.FRONTEND_URL) {
    warnings.push("FRONTEND_URL is missing. Links in emails may point to the wrong website.");
  }

  return { errors, warnings };
};

/** Print any problems, and stop the process if the server can't run correctly. */
export const requireValidEnvironment = () => {
  const { errors, warnings } = checkEnvironment();
  for (const warning of warnings) console.warn(`[Config] ${warning}`);
  if (!errors.length) return;

  console.error("\nThe server can't start. Fix these settings in backend/.env:");
  for (const error of errors) console.error(`  - ${error}`);
  console.error("backend/.env.example describes every setting.\n");
  process.exit(1);
};
