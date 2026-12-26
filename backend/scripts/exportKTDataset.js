// SPDX-License-Identifier: MIT
/**
 * Writes learning results for research: results.csv and dataset.json. Names, emails and
 * database ids are left out. ml/README.md describes the columns.
 *
 *   npm run kt:dataset:export -- --seed 42        generated students, no database needed
 *   npm run kt:dataset:export                     from the database in MONGO_URI
 *
 * Generated: --students 1000
 * Database:  --exclude-synthetic, --lookback-days 365
 * Both:      --out <folder>
 */
import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import LearningEvent from "../models/learningEventModel.js";
import { buildDataset } from "../synthetic/dataset.js";
import { findSyntheticUserIds } from "../synthetic/labels.js";
import { buildResearchRows, toCsv, toLearningEvents } from "../utils/ktResearchExport.js";
import { RESULT_EVENTS } from "../utils/ktMasteryEngine.js";

const text = { type: "string" };

const readGenerated = (values) => {
  const dataset = buildDataset({ seed: values.seed, students: values.students || 1000 });
  return {
    rows: buildResearchRows(toLearningEvents(dataset), { keepOrder: true }),
    source: {
      kind: "generated",
      seed: dataset.seed,
      sizes: dataset.sizes,
      generatorVersion: dataset.generatorVersion,
      checksum: dataset.checksum,
    },
  };
};

const readDatabase = async (values) => {
  const days = Number(values["lookback-days"] || 365);
  if (!(days > 0)) throw new Error("--lookback-days must be a number above 0");
  const excludeSynthetic = Boolean(values["exclude-synthetic"]);
  await connectDB();
  const events = await LearningEvent.find({
    eventTimestamp: { $gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000) },
    eventType: { $in: RESULT_EVENTS },
  }).lean();
  return {
    rows: buildResearchRows(events, {
      syntheticUserIds: await findSyntheticUserIds(),
      excludeSynthetic,
    }),
    source: { kind: "database", lookbackDays: days, excludeSynthetic },
  };
};

const run = async () => {
  const { values } = parseArgs({
    options: {
      seed: text,
      students: text,
      out: text,
      "lookback-days": text,
      "exclude-synthetic": { type: "boolean" },
    },
  });
  const { rows, source } = values.seed ? readGenerated(values) : await readDatabase(values);
  if (rows.length === 0) throw new Error("There are no results to export");

  const folder = values.out || path.join("ml", "data", source.kind);
  const csv = toCsv(rows);
  const count = (name) => new Set(rows.map((row) => row[name])).size;
  const description = {
    source,
    results: rows.length,
    syntheticResults: rows.filter((row) => row.synthetic).length,
    students: count("student"),
    courses: count("course"),
    topics: count("topic"),
    sha256: crypto.createHash("sha256").update(csv).digest("hex"),
  };
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "results.csv"), csv);
  fs.writeFileSync(path.join(folder, "dataset.json"), `${JSON.stringify(description, null, 2)}\n`);
  console.log(`Written to ${folder}:`, description);
};

try {
  await run();
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
