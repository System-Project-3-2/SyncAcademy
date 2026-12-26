// SPDX-License-Identifier: MIT
/**
 * Give quiz questions without a topic the topics of their source material, and list
 * those a teacher must tag. Back up the database first, and recalculate afterwards.
 *
 *   npm run topic-tags:repair -- --dry-run   count only, change nothing
 *   npm run topic-tags:repair
 */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { repairTopicTags } from "../services/learningRecordRepair.js";

const dryRun = process.argv.includes("--dry-run");
await connectDB();
try {
  const { questions, repaired, resultsMoved, renamedTopics, untagged } = await repairTopicTags({
    dryRun,
  });
  console.log(`\nChecked ${questions} questions.`);
  console.log(`${dryRun ? "Would tag" : "Tagged"} ${repaired}.`);
  if (!dryRun) console.log(`Moved ${resultsMoved} results to their real topic.`);
  console.log(`Topic names in results ${dryRun ? "to correct" : "corrected"}: ${renamedTopics}.`);
  if (untagged.length) {
    console.log(`\n${untagged.length} questions need a topic from their teacher:`);
    for (const { course, quiz, question, text } of untagged) {
      console.log(`  ${course} | ${quiz} | question ${question}: ${text.slice(0, 80)}`);
    }
  }
  if (!dryRun) console.log("\nNow run: npm run kt:recalculate");
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
