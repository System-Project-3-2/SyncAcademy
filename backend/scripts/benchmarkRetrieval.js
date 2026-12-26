// SPDX-License-Identifier: MIT
/**
 * Measures search time with generated chunks. Uses a new database on a throwaway
 * server, and deletes it afterwards. No AI model is called: the time to embed the
 * question is not included.
 *
 *   MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm run retrieval:benchmark -- 1000 10000
 */
import crypto from "node:crypto";
import mongoose from "mongoose";

const RUNS = 15;
const DIMENSION = 384;
const CHUNKS_PER_MATERIAL = 50;
const COURSES = 10; // the student is enrolled in one of them
const sizes = process.argv.slice(2).map(Number).filter(Boolean);
if (!process.env.MONGO_TEST_URI) {
  console.error("Set MONGO_TEST_URI to a MongoDB server for tests.");
  process.exit(1);
}
Object.assign(process.env, { EMBEDDING_PROVIDER: "huggingface", HUGGINGFACE_API_KEY: "none" });

// ── Generated data, the same on every run ────────────────────────────────────

let state = 42;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const words = Array.from({ length: 3000 }, () =>
  Array.from({ length: 7 }, () => String.fromCharCode(97 + Math.floor(random() * 26))).join(""),
);
const word = () => words[Math.floor(random() ** 2 * words.length)]; // some words are common
const direction = Array.from({ length: DIMENSION }, () => random() - 0.5);
// Texts of one subject have similar vectors, so most chunks pass the similarity limit
const vector = () => direction.map((value) => value + (random() - 0.5));

globalThis.fetch = async () => Response.json(vector());

const { semanticSearch } = await import("../controllers/searchController.js");
const { retrieve, clearChunkCache, STRATEGY_NAMES } =
  await import("../services/retrieval/index.js");
const load = async (name) => (await import(`../models/${name}Model.js`)).default;
const [Material, MaterialChunk, Course, Enrollment] = await Promise.all(
  ["material", "materialChunk", "course", "enrollment"].map(load),
);

const admin = { _id: new mongoose.Types.ObjectId(), role: "admin" };
const student = { _id: new mongoose.Types.ObjectId(), role: "student" };

const addData = async (size) => {
  const courses = await Course.create(
    Array.from({ length: COURSES }, (_, i) => ({
      courseNo: `BENCH-${i}`,
      courseTitle: `Course ${i}`,
      createdBy: admin._id,
    })),
  );
  await Enrollment.create({ student: student._id, course: courses[0]._id, status: "active" });
  const materials = await Material.insertMany(
    Array.from({ length: Math.ceil(size / CHUNKS_PER_MATERIAL) }, (_, i) => ({
      title: `Material ${i}`,
      courseTitle: `Course ${i % COURSES}`,
      courseNo: `BENCH-${i % COURSES}`,
      type: "lecture",
      fileUrl: "https://example.com/file.pdf",
      uploadedBy: admin._id,
    })),
  );
  for (const material of materials) {
    await MaterialChunk.collection.insertMany(
      Array.from({ length: CHUNKS_PER_MATERIAL }, (_, position) => ({
        materialId: material._id,
        chunkText: Array.from({ length: 80 }, word).join(" "),
        embedding: vector(),
        position,
      })),
    );
  }
};

// ── Measuring ────────────────────────────────────────────────────────────────

const newQuery = () => Array.from({ length: 6 }, word).join(" ");

const time = async (work) => {
  const start = performance.now();
  await work();
  return performance.now() - start;
};

const median = async (work) => {
  const times = [];
  for (let i = 0; i < RUNS; i += 1) times.push(await time(work));
  return times.sort((a, b) => a - b)[Math.floor(RUNS / 2)];
};

const search = async (user) => {
  let reply;
  const res = { status: () => res, json: (body) => (reply = body) };
  await semanticSearch({ body: { query: newQuery() }, user }, res);
  if (!Array.isArray(reply)) throw new Error(reply?.message || "Search failed");
};

const report = {};
for (const size of sizes.length ? sizes : [1000, 10000]) {
  const dbName = `retrieval_benchmark_${crypto.randomUUID().slice(0, 8)}`;
  await mongoose.connect(process.env.MONGO_TEST_URI, { dbName });
  try {
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    await addData(size);
    const row = {};
    for (const [name, user] of Object.entries({ student, admin })) {
      clearChunkCache();
      row[`${name}: first search`] = await time(() => search(user));
      row[`${name}: later searches`] = await median(() => search(user));
    }
    for (const strategy of STRATEGY_NAMES) {
      const run = () => retrieve({ queries: [newQuery()], materialScope: {}, strategy });
      row[`admin: ${strategy}`] = await median(run);
    }
    row["memory, MB"] = process.memoryUsage().rss / 1024 / 1024;
    report[`${size} chunks`] = Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, Math.round(value)]),
    );
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
console.log(`Milliseconds, median of ${RUNS} runs except "first search". Node ${process.version}.`);
for (const [size, row] of Object.entries(report)) console.log(size, JSON.stringify(row, null, 2));
