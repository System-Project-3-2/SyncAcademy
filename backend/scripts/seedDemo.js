// SPDX-License-Identifier: MIT
/** Adds the demo accounts and course. Usage: npm run seed:demo */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { requireValidEnvironment } from "../config/env.js";
import { DEMO_PASSWORD, DEMO_USERS } from "../demo/demoCourse.js";
import { seedDemo } from "../demo/seedDemo.js";

requireValidEnvironment();
await connectDB();

try {
  const { materials, chunks, searchProblem } = await seedDemo();

  console.log(`\nThe demo course is ready: ${materials} materials, ${chunks} searchable chunks.`);
  console.log(`\nSign in with password ${DEMO_PASSWORD}:`);
  for (const [role, { email }] of Object.entries(DEMO_USERS))
    console.log(`  ${role.padEnd(8)} ${email}`);
  if (searchProblem) {
    console.warn(`\nSearch and the tutor won't find the demo materials yet.\n${searchProblem}`);
    console.warn("Fix this and run 'npm run seed:demo' again. Everything else works.");
  }
} catch (error) {
  console.error(`\nThe demo was not added. ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
