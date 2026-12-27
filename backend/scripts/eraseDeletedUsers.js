// SPDX-License-Identifier: MIT
/**
 * Delete what is left of people whose account was deleted before version 1.0.0, when
 * only the account itself was removed. Back up the database first.
 *
 *   npm run users:erase-deleted -- --dry-run   count only, change nothing
 *   npm run users:erase-deleted
 */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/userModel.js";
import { erasePerson, findDeletedPeople } from "../services/personalData.js";

const dryRun = process.argv.includes("--dry-run");
await connectDB();
try {
  const people = await findDeletedPeople();
  console.log(`\nFound data of ${people.length} deleted accounts.`);
  if (people.length && !dryRun) {
    const admin = await User.findOne({ role: "admin" }).sort("createdAt").select("name").lean();
    if (!admin) throw new Error("There is no administrator who could take over courses");
    let filesNotDeleted = 0;
    for (const id of people) filesNotDeleted += (await erasePerson(id, admin._id)).filesNotDeleted;
    console.log(`Deleted it. Courses without a teacher now belong to ${admin.name}.`);
    if (filesNotDeleted) console.log(`${filesNotDeleted} files could not be deleted.`);
  }
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
