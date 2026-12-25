// SPDX-License-Identifier: MIT
import { canAccessCourse, canManageCourse } from "../utils/courseAccess.js";

const guard = (check, message) => async (req, res, next) => {
  try {
    const courseId = req.params.courseId || req.body?.courseId;
    if (!courseId) return res.status(400).json({ message: "courseId is required" });
    if (await check(req.user._id, courseId, req.user.role)) return next();
    return res.status(403).json({ message });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/** Enrolled students, the course's teachers, and admins. */
export const requireCourseAccess = guard(canAccessCourse, "You do not have access to this course");

/** The course's teachers and admins. */
export const requireCourseManager = guard(
  canManageCourse,
  "You can only do this in your own courses",
);
