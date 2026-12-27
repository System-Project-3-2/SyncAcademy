// SPDX-License-Identifier: MIT
/**
 * Runs the real API against a throwaway MongoDB.
 * Email, Cloudinary, the embedding service and Ollama are replaced with fakes,
 * and backend/.env is never loaded, so tests can't touch real data or services.
 */
import { after, before } from "node:test";
import crypto from "node:crypto";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import request from "supertest";

const ENV_FILE = new URL("../../.env", import.meta.url);

const realDatabaseUris = [
  process.env.MONGO_URI,
  fs.existsSync(ENV_FILE) && dotenv.parse(fs.readFileSync(ENV_FILE)).MONGO_URI,
].filter(Boolean);

Object.assign(process.env, {
  NODE_ENV: "test",
  JWT_SECRET: "test-secret",
  EMBEDDING_PROVIDER: "huggingface",
  HUGGINGFACE_API_KEY: "test-key",
  OLLAMA_BASE_URL: "http://ollama.test",
  EMAIL_USER: "test@example.com",
  EMAIL_PASS: "test-pass",
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: "test-secret",
});
delete process.env.MONGO_URI;
delete process.env.ALLOW_TEST_EMAILS;
delete process.env.CORS_ORIGINS;
delete process.env.FRONTEND_URL;

console.log = () => {}; // the app logs every email and tutor step

// ── Fakes ────────────────────────────────────────────────────────────────────

export const sentEmails = [];
nodemailer.createTransport = () => ({ sendMail: async (mail) => sentEmails.push(mail) });

/** Prompts the tutor or quiz generator sent to the model. */
export const modelPrompts = [];
export const fakeModel = {
  isOnline: true,
  quizReply: "{}",
  /** What the tutor's model writes. A test may replace this. */
  tutorReply: () => "Answer from the course materials.",
};

// Texts that share words get similar vectors
const fakeEmbedding = (text) => {
  const vector = new Array(256).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    vector[crypto.createHash("md5").update(word).digest()[0]] += 1;
  }
  return vector;
};

globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  const body = options.body ? JSON.parse(options.body) : {};

  if (target.startsWith("https://router.huggingface.co/")) {
    return Response.json(fakeEmbedding(body.inputs.replace(/^Represent this sentence[^:]*: /, "")));
  }
  if (target.startsWith(process.env.OLLAMA_BASE_URL)) {
    if (!fakeModel.isOnline)
      throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
    if (target.endsWith("/api/tags")) return Response.json({ models: [{ name: "llama3.1" }] });
    modelPrompts.push(body.messages.map((m) => m.content).join("\n"));
    // The tutor streams its answers; the quiz generator asks for one JSON reply
    const content = body.stream ? fakeModel.tutorReply(body.messages) : fakeModel.quizReply;
    return Response.json({ message: { content } });
  }
  throw new Error(`Tests must not call ${target}`);
};

const { default: cloudinary } = await import("../../config/cloudinary.js");
cloudinary.uploader.upload = async () => ({
  secure_url: "https://res.cloudinary.com/test-cloud/raw/upload/v1/uploaded.pdf",
});
cloudinary.uploader.destroy = async () => ({ result: "ok" });
cloudinary.api.resource = async () => {
  throw new Error("not found");
};

// ── Database ─────────────────────────────────────────────────────────────────

const startDatabase = async () => {
  if (process.env.MONGO_TEST_URI) {
    if (realDatabaseUris.includes(process.env.MONGO_TEST_URI)) {
      throw new Error("MONGO_TEST_URI must not be the same as MONGO_URI");
    }
    return { uri: process.env.MONGO_TEST_URI, stop: async () => {} };
  }
  if (!process.env.MONGOMS_SYSTEM_BINARY && process.env.MONGO_TEST_DOWNLOAD !== "true") {
    throw new Error(
      "API tests need a MongoDB server. Set MONGO_TEST_URI (for example mongodb://127.0.0.1:27017), " +
        "or MONGOMS_SYSTEM_BINARY (path to mongod), or MONGO_TEST_DOWNLOAD=true to download one.",
    );
  }
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  const server = await MongoMemoryServer.create();
  return { uri: server.getUri(), stop: () => server.stop() };
};

let database;

before(async () => {
  database = await startDatabase();
  // A new, randomly named database, so nothing that exists is changed or dropped
  await mongoose.connect(database.uri, {
    dbName: `syncacademy_test_${crypto.randomUUID().slice(0, 8)}`,
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
});

after(async () => {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await database?.stop();
});

// ── Test data ────────────────────────────────────────────────────────────────

export const { default: app } = await import("../../app.js");
const { signToken } = await import("../../utils/token.js");
const model = async (name) => (await import(`../../models/${name}Model.js`)).default;

export const User = await model("user");
export const Course = await model("course");
export const Enrollment = await model("enrollment");
export const Material = await model("material");
export const MaterialChunk = await model("materialChunk");
export const LearningEvent = await model("learningEvent");
export const TopicMastery = await model("topicMastery");
export const TopicTaxonomy = await model("topicTaxonomy");
export const Quiz = await model("quiz");
export const Assignment = await model("assignment");
export const Submission = await model("submission");
export const QuizAttempt = await model("quizAttempt");
export const SyntheticDataset = await model("syntheticDataset");
export const SyntheticLearner = await model("syntheticLearner");

export const api = request(app);
export const PASSWORD = "correct-password";
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

const DOMAINS = { student: "stud.kuet.ac.bd", teacher: "kuet.ac.bd", admin: "admin.kuet.ac.bd" };
let counter = 0;

export const createUser = (role = "student", fields = {}) => {
  counter += 1;
  return User.create({
    name: `${role} ${counter}`,
    email: `${role}${counter}@${DOMAINS[role]}`,
    password: PASSWORD_HASH,
    role,
    isVerified: true,
    ...fields,
  });
};

/** Send a request as a user, or anonymously when user is null. */
export const as = (user) => {
  const call = (method) => (url, body) => {
    const req = api[method](url);
    if (user) req.set("Authorization", `Bearer ${signToken(user)}`);
    return body === undefined ? req : req.send(body);
  };
  return { get: call("get"), post: call("post"), put: call("put"), delete: call("delete") };
};

export const enroll = (student, course, status = "active") =>
  Enrollment.create({ student: student._id, course: course._id, status });

export const createCourse = (teacher, fields = {}) => {
  counter += 1;
  return Course.create({
    courseNo: `CSE-${1000 + counter}`,
    courseTitle: `Course ${counter}`,
    createdBy: teacher._id,
    ...fields,
  });
};

export const createMaterial = async (course, teacher, text, fields = {}, chunkFields = {}) => {
  const material = await Material.create({
    title: `Notes for ${course.courseNo}`,
    courseTitle: course.courseTitle,
    courseNo: course.courseNo,
    type: "lecture",
    fileUrl: "https://res.cloudinary.com/test-cloud/raw/upload/v1/notes.pdf",
    originalFileName: "notes.pdf",
    textContent: text,
    uploadedBy: teacher._id,
    ...fields,
  });
  await MaterialChunk.create({
    materialId: material._id,
    chunkText: text,
    embedding: fakeEmbedding(text),
    ...chunkFields,
  });
  return material;
};

/** The code in the newest email to this address. */
export const lastCodeFor = (email) =>
  sentEmails
    .filter((mail) => mail.to === email)
    .at(-1)
    ?.text.match(/\b\d{6}\b/)?.[0];

/** Let another code be requested without waiting a minute. */
export const skipResendWait = (user) =>
  User.updateOne({ _id: user._id }, { $set: { otpSentAt: new Date(0) } });

/** Wait for work that carries on after the response was sent. */
export const waitUntil = async (check) => {
  for (let i = 0; i < 100; i += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting");
};
