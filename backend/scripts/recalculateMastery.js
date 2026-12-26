// SPDX-License-Identifier: MIT
/**
 * Calculate all mastery scores again with the current formula, and remove answers that
 * older versions recorded twice. Back up the database first. It can be repeated.
 *
 *   npm run kt:recalculate -- --dry-run   count only, change nothing
 *   npm run kt:recalculate
 */
import "dotenv/config";
import mongoose from "mongoose";
import { MASTERY_VERSION } from "../config/masteryConfig.js";
import connectDB from "../config/db.js";
import { recalculateMastery } from "../services/learningRecordRepair.js";

const dryRun = process.argv.includes("--dry-run");
await connectDB();
try {
  const { repeatedAnswers, topics, saved, removed } = await recalculateMastery({ dryRun });
  if (dryRun) {
    console.log(
      `\nWould recalculate ${topics} scores and remove ${repeatedAnswers} repeated answers.`,
    );
  } else {
    console.log(`\nRemoved ${repeatedAnswers} answers that were recorded twice.`);
    console.log(
      `Saved ${saved} scores with ${MASTERY_VERSION}, and removed ${removed} without results.`,
    );
  }
} catch (error) {
  console.error(`\nStopped: ${error.message}\nRun the command again to continue.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
