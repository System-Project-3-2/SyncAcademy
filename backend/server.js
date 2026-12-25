// SPDX-License-Identifier: MIT
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import { requireValidEnvironment } from "./config/env.js";
import deleteResolvedFeedbacks from "./utils/cleanupResolvedFeedbacks.js";
import Course, { generateCourseCode } from "./models/courseModel.js";

requireValidEnvironment();

// Backfill courseCode for any existing courses that don't have one
const backfillCourseCodes = async () => {
  try {
    const coursesWithoutCode = await Course.find({
      $or: [{ courseCode: { $exists: false } }, { courseCode: null }, { courseCode: "" }],
    });
    if (coursesWithoutCode.length > 0) {
      for (const course of coursesWithoutCode) {
        course.courseCode = generateCourseCode();
        await course.save();
      }
      console.log(
        `[Migration] Generated courseCode for ${coursesWithoutCode.length} existing course(s)`,
      );
    }
  } catch (err) {
    console.warn("[Migration] courseCode backfill skipped:", err.message);
  }
};

connectDB().then(backfillCourseCodes);
deleteResolvedFeedbacks();

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
