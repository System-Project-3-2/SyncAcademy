// SPDX-License-Identifier: MIT
import fs from "node:fs";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { normalizeEmail } from "../utils/validation.js";

const MINUTE = 60 * 1000;

/** Origins allowed to call the API from a browser. */
export const allowedOrigins = () => {
  const configured = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (configured.length) return configured;

  const origins = [
    (process.env.FRONTEND_URL || "https://syncacademy.onrender.com").replace(/\/+$/, ""),
  ];
  if (process.env.NODE_ENV !== "production") {
    origins.push("http://localhost:3000", "http://127.0.0.1:3000");
  }
  return origins;
};

export const corsOptions = {
  origin: (origin, callback) => callback(null, !origin || allowedOrigins().includes(origin)),
};

const hasOperatorKey = (value) => {
  if (Array.isArray(value)) return value.some(hasOperatorKey);
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, inner]) => key.startsWith("$") || hasOperatorKey(inner));
};

/** Reject database operators such as {"$ne": ""} sent in place of plain values. */
export const rejectQueryOperators = (req, res, next) => {
  const structuredQuery = Object.values(req.query || {}).some(
    (value) => value !== null && typeof value === "object",
  );
  if (structuredQuery || hasOperatorKey(req.body)) {
    return res.status(400).json({ message: "Invalid request" });
  }
  next();
};

/** Uploads land in a temporary folder. Remove those a refused or failed request never used. */
export const removeUnusedUploads = (req, res, next) => {
  res.on("close", () => {
    for (const { path } of [req.file, ...(req.files || [])].filter(Boolean)) {
      fs.rm(path, { force: true }, () => {});
    }
  });
  next();
};

const GENERIC_ERROR = "Something went wrong on the server. Please try again.";

/** Log the details of a server error, but don't send them to the client. */
export const hideServerErrors = (req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode !== 500) return sendJson(body);

    const detail = body?.message || body?.error || "Unknown error";
    if (/^Cast to .+ failed/.test(detail)) {
      res.status(400);
      return sendJson({ message: "Invalid ID or value in the request" });
    }
    if (/^\w+ validation failed: /.test(detail)) {
      res.status(400);
      return sendJson({ message: "Some of the values sent are missing or not allowed" });
    }
    console.error(`[500] ${req.method} ${req.baseUrl}${req.path}: ${detail}`);
    return sendJson({ message: GENERIC_ERROR });
  };
  next();
};

const limiter = ({ minutes, limit, key, message, ...rest }) =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit,
    keyGenerator: key,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message },
    // Tests share one address, so limits stay off there unless a test asks for them
    skip: () => process.env.NODE_ENV === "test" && process.env.TEST_RATE_LIMITS !== "true",
    ...rest,
  });

const byIp = (req) => ipKeyGenerator(req.ip || "unknown");
// A classroom often shares one IP address, so strict limits also use the account
const byIpAndEmail = (req) => `${byIp(req)}|${normalizeEmail(req.body?.email)}`;
const byUser = (req) => String(req.user._id);

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const SLOW_DOWN = "You're sending requests too quickly. Please wait a moment.";

export const authIpLimiter = limiter({ minutes: 15, limit: 300, key: byIp, message: TOO_MANY });
export const loginLimiter = limiter({
  minutes: 15,
  limit: 10,
  key: byIpAndEmail,
  message: TOO_MANY,
  skipSuccessfulRequests: true,
});
export const otpSendLimiter = limiter({
  minutes: 60,
  limit: 5,
  key: byIpAndEmail,
  message: TOO_MANY,
});
export const otpCheckLimiter = limiter({
  minutes: 15,
  limit: 15,
  key: byIpAndEmail,
  message: TOO_MANY,
});
export const accountLimiter = limiter({ minutes: 15, limit: 20, key: byUser, message: TOO_MANY });
export const chatLimiter = limiter({ minutes: 1, limit: 15, key: byUser, message: SLOW_DOWN });
export const searchLimiter = limiter({ minutes: 1, limit: 40, key: byUser, message: SLOW_DOWN });
export const quizGenerationLimiter = limiter({
  minutes: 10,
  limit: 10,
  key: byUser,
  message: SLOW_DOWN,
});
