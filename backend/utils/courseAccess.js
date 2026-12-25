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
