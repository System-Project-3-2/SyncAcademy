// SPDX-License-Identifier: MIT
/**
 * Make synthetic courses, students and results, the same as the admin page does.
 *
 *   npm run synthetic -- --seed 42                          save in the database
 *   npm run synthetic -- --seed 42 --out data.json          write a file, use no database
 *   npm run synthetic -- --cleanup synth-42                 remove a saved dataset
 *
 * Sizes: --teachers --students --courses-per-teacher --materials-per-course
 *        --quizzes-per-course --events-per-enrollment --enrollments-per-student
 * Others: --namespace, --password, --real-files, --end-date 2026-01-31
 *
 * The same seed, sizes and generator version give the same checksum.
 */
import "dotenv/config";
import fs from "node:fs";
import { parseArgs } from "node:util";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { buildDataset, SIZES } from "../synthetic/dataset.js";
import { removeDataset, saveDataset, toNamespace } from "../synthetic/store.js";

const toFlag = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const text = { type: "string" };

const run = async () => {
  const { values } = parseArgs({
    options: {
      seed: text,
      namespace: text,
      password: text,
      out: text,
      cleanup: text,
      "end-date": text,
      "real-files": { type: "boolean" },
      ...Object.fromEntries(Object.keys(SIZES).map((name) => [toFlag(name), text])),
    },
  });

  if (values.cleanup !== undefined) {
    const namespace = toNamespace(values.cleanup);
    if (!namespace) throw new Error("Give the namespace to remove");
    await connectDB();
    console.log(`Removed '${namespace}':`, await removeDataset(namespace));
    return;
  }

  if (!values.seed) throw new Error("Give a seed, for example: --seed 42");
  const endDate = values["end-date"] ? new Date(values["end-date"]) : new Date();
  if (Number.isNaN(endDate.getTime())) throw new Error("--end-date must be a date");

  const sizes = Object.fromEntries(Object.keys(SIZES).map((name) => [name, values[toFlag(name)]]));
  const dataset = buildDataset({ seed: values.seed, ...sizes });
  console.log(`Synthetic data, seed ${dataset.seed}. Checksum: ${dataset.checksum}`);

  if (values.out) {
    fs.writeFileSync(values.out, JSON.stringify(dataset));
    console.log(`Written to ${values.out}`);
    return;
  }

  const namespace = toNamespace(values.namespace || `synth-${dataset.seed}`);
  await connectDB();
  const { summary, searchProblem, sampleAccounts } = await saveDataset({
    dataset,
    namespace,
    password: values.password || "password123",
    realFiles: Boolean(values["real-files"]),
    endDate,
  });
  console.log(`Saved as '${namespace}':`, summary);
  console.log("Sample accounts:", sampleAccounts);
  if (searchProblem) {
    console.warn(`\nSearch and the tutor won't find these materials.\n${searchProblem}`);
    console.warn("Fix this, remove the dataset and make it again. Everything else works.");
  }
};

try {
  await run();
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
