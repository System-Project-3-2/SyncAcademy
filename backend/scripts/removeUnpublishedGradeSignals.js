// SPDX-License-Identifier: MIT
/**
 * One-time clean-up for databases used before grades were held back until publication.
 * Removes the effect of unpublished assignment grades on mastery and recommendations.
 */
import "dotenv/config";
import mongoose from "mongoose";
import Assignment from "../models/assignmentModel.js";
import { removeAssignmentSignals } from "../services/assignmentSignalService.js";

const run = async () => {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing");
  await mongoose.connect(process.env.MONGO_URI);

  const assignments = await Assignment.find({ isResultPublished: { $ne: true } });
  for (const assignment of assignments) await removeAssignmentSignals(assignment);

  console.log(`Checked ${assignments.length} assignment(s) with unpublished results`);
};

run()
  .catch((error) => {
    console.error("Clean-up failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
