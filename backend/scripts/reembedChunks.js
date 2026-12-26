// SPDX-License-Identifier: MIT
/**
 * Give stored chunks new vectors after the embedding model was changed, and label
 * chunks saved before models were recorded. Back up the database first.
 *
 *   npm run chunks:reembed -- --dry-run   count only, change nothing
 *   npm run chunks:reembed                chunks without the current model
 *   npm run chunks:reembed -- --all       every chunk
 */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { reembedChunks } from "../services/retrieval/reembed.js";

const dryRun = process.argv.includes("--dry-run");
await connectDB();
try {
  const { model, materials, chunks } = await reembedChunks({
    all: process.argv.includes("--all"),
    dryRun,
    onMaterial: ({ title, chunks: count }) => console.log(`  ${title}: ${count} chunks`),
  });
  console.log(
    `\n${dryRun ? "Would update" : "Updated"} ${chunks} chunks of ${materials} materials. Model: ${model}`,
  );
} catch (error) {
  console.error(`\nStopped: ${error.message}\nRun the command again to continue.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
