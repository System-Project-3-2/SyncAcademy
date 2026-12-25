// SPDX-License-Identifier: MIT
import Course from "../models/courseModel.js";
import Enrollment from "../models/enrollmentModel.js";

const isSameId = (a, b) => a.toString() === b.toString();

const isCourseTeacher = (course, userId) =>
  isSameId(course.createdBy, userId) ||
  (course.coTeachers || []).some((id) => isSameId(id, userId));

/**
 * Can the user change the course and its content?
 * Admins always can; otherwise only the course's teacher and co-teachers.
 */
export const canManageCourse = async (userId, courseId, userRole) => {
  if (userRole === "admin") return true;

  const course = await Course.findById(courseId).lean();
  return !!course && isCourseTeacher(course, userId);
};

/**
 * Can the user view the course and its content?
 * Anyone who can manage it, plus actively enrolled students.
 */
export const canAccessCourse = async (userId, courseId, userRole) => {
  if (userRole === "admin") return true;

  const course = await Course.findById(courseId).lean();
  if (!course) return false;
  if (isCourseTeacher(course, userId)) return true;

  const enrollment = await Enrollment.findOne({
    student: userId,
    course: courseId,
    status: "active",
  }).lean();
  return !!enrollment;
};

/** Course numbers the user may read materials from, or null for "all" (admins). */
const readableCourseNos = async (user) => {
  if (user.role === "admin") return null;

  if (user.role === "teacher") {
    return Course.distinct("courseNo", {
      $or: [{ createdBy: user._id }, { coTeachers: user._id }],
    });
  }

  const courseIds = await Enrollment.distinct("course", { student: user._id, status: "active" });
  return Course.distinct("courseNo", { _id: { $in: courseIds } });
};

/**
 * Build a Material query limited to what the user may read.
 * Optional filters are added on top, so they can narrow the result but never widen it.
 */
export const buildMaterialScope = async (user, { courseNo, type } = {}) => {
  const conditions = [];

  const courseNos = await readableCourseNos(user);
  if (courseNos) {
    const inReadableCourse = { courseNo: { $in: courseNos } };
    conditions.push(
      user.role === "teacher"
        ? { $or: [inReadableCourse, { uploadedBy: user._id }] }
        : inReadableCourse,
    );
  }

  if (typeof courseNo === "string" && courseNo) conditions.push({ courseNo });
  if (typeof type === "string" && type) conditions.push({ type });

  return conditions.length ? { $and: conditions } : {};
};
