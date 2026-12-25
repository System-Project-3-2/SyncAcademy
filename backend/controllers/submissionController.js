// SPDX-License-Identifier: MIT
/**
 * Submission Controller
 * Handles assignment submissions, grading and marked scripts
 */
import Assignment from "../models/assignmentModel.js";
import Submission from "../models/submissionModel.js";
import Enrollment from "../models/enrollmentModel.js";
import User from "../models/userModel.js";
import { deleteFile, saveFile } from "../utils/fileStorage.js";
import { canManageCourse } from "../utils/courseAccess.js";
import { createNotification } from "../utils/notificationHelper.js";
import { sendEmail } from "../utils/sendEmail.js";
import { syncAssignmentSignals } from "../services/assignmentSignalService.js";

/**
 * Submit assignment (student uploads file)
 * @route POST /api/assignments/:id/submit
 * @access Student (enrolled)
 */
export const submitAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    // Block new/updated submissions once results are published
    if (assignment.isResultPublished) {
      return res
        .status(403)
        .json({ message: "Submissions are closed. Results have been published." });
    }

    // Check enrollment
    const enrolled = await Enrollment.findOne({
      student: req.user._id,
      course: assignment.course,
      status: "active",
    }).lean();

    if (!enrolled) {
      return res.status(403).json({ message: "You are not enrolled in this course" });
    }

    if (!assignment.isPublished) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    // Checked before touching any file, so a refused submission can't remove the earlier one
    const now = new Date();
    const isLate = assignment.dueDate ? now > new Date(assignment.dueDate) : false;
    if (isLate && !assignment.allowLateSubmission) {
      return res
        .status(403)
        .json({ message: "Late submission is not allowed for this assignment" });
    }

    // Check if already submitted
    const existing = await Submission.findOne({
      assignment: assignment._id,
      student: req.user._id,
    });

    let fileUrl = existing?.fileUrl || "";
    let fileName = existing?.fileName || "";

    if (req.file) {
      fileUrl = await saveFile(req.file.path);
      fileName = req.file.originalname;
      // Remove the replaced file only once the new one is safely stored
      if (existing?.fileUrl) {
        try {
          await deleteFile(existing.fileUrl);
        } catch {
          /* best effort */
        }
      }
    }

    const { textContent } = req.body;

    if (existing) {
      // Update existing submission
      existing.fileUrl = fileUrl;
      existing.fileName = fileName;
      if (textContent !== undefined) existing.textContent = textContent;
      existing.submittedAt = now;
      existing.isLate = isLate;
      await existing.save();

      const populated = await Submission.findById(existing._id)
        .populate("student", "name email avatar")
        .populate("assignment", "title dueDate totalMarks");

      return res.json(populated);
    }

    // Create new submission
    const submission = await Submission.create({
      assignment: assignment._id,
      student: req.user._id,
      fileUrl,
      fileName,
      textContent: textContent || "",
      submittedAt: now,
      isLate,
    });

    const populated = await Submission.findById(submission._id)
      .populate("student", "name email avatar")
      .populate("assignment", "title dueDate totalMarks");

    res.status(201).json(populated);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "You have already submitted this assignment" });
    }
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get student's own submission for an assignment
 * @route GET /api/assignments/:id/my-submission
 * @access Student
 */
export const getMySubmission = async (req, res) => {
  try {
    const submission = await Submission.findOne({
      assignment: req.params.id,
      student: req.user._id,
    })
      .populate("student", "name email avatar")
      .populate("gradedBy", "name email avatar")
      .populate("assignment", "title dueDate totalMarks isResultPublished allowLateSubmission");

    if (submission) {
      const sub = submission.toObject();
      // Hide grade info if result is not published
      if (!sub.assignment?.isResultPublished) {
        sub.grade = null;
        sub.feedback = "";
        sub.gradedBy = null;
        sub.gradedAt = null;
      }
      // Hide evaluated file if teacher has not enabled visibility
      if (!sub.showEvaluatedToStudent) {
        sub.evaluatedFileUrl = "";
      }
      return res.json(sub);
    }

    res.json(null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get all submissions for an assignment (teacher view)
 * @route GET /api/assignments/:id/submissions
 * @access Teacher (own course), Admin
 */
export const getSubmissions = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const submissions = await Submission.find({ assignment: assignment._id })
      .populate("student", "name email avatar idNumber")
      .populate("gradedBy", "name email avatar")
      .sort({ submittedAt: -1 });

    // Also get total enrolled students for stats
    const totalEnrolled = await Enrollment.countDocuments({
      course: assignment.course,
      status: "active",
    });

    res.json({
      submissions,
      stats: {
        totalEnrolled,
        totalSubmitted: submissions.length,
        totalGraded: submissions.filter((s) => s.grade !== null && s.grade !== undefined).length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Grade a submission
 * @route PUT /api/assignments/:id/submissions/:submissionId/grade
 * @access Teacher (own course), Admin
 */
export const gradeSubmission = async (req, res) => {
  try {
    const { grade, feedback } = req.body;

    if (grade === undefined || grade === null) {
      return res.status(400).json({ message: "Grade is required" });
    }

    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (
      !Number.isFinite(Number(grade)) ||
      Number(grade) < 0 ||
      Number(grade) > assignment.totalMarks
    ) {
      return res
        .status(400)
        .json({ message: `Grade must be between 0 and ${assignment.totalMarks}` });
    }

    const submission = await Submission.findOne({
      _id: req.params.submissionId,
      assignment: assignment._id,
    });

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    submission.grade = Number(grade);
    submission.feedback = feedback || "";
    submission.gradedBy = req.user._id;
    submission.gradedAt = new Date();
    await submission.save();

    if (assignment.isResultPublished) {
      await syncAssignmentSignals(assignment, submission);
    }

    const populated = await Submission.findById(submission._id)
      .populate("student", "name email avatar")
      .populate("gradedBy", "name email avatar")
      .populate("assignment", "title dueDate totalMarks");

    res.json(populated);

    // Non-blocking: notify the student that their submission was graded
    createNotification({
      recipient: submission.student,
      type: "assignment_graded",
      title: "Assignment Graded",
      message: `Your submission for "${assignment.title}" has been graded.`,
      link: `/student/courses/${assignment.course}/assignments/${assignment._id}/submit`,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get all grades for a student across all courses
 * @route GET /api/assignments/my-grades
 * @access Student
 */
export const getMyGrades = async (req, res) => {
  try {
    const submissions = await Submission.find({ student: req.user._id })
      .populate({
        path: "assignment",
        select: "title dueDate totalMarks course isResultPublished",
        populate: {
          path: "course",
          select: "courseNo courseTitle",
        },
      })
      .populate("gradedBy", "name email avatar")
      .sort({ submittedAt: -1 });

    // Hide grade info for assignments where result is not published
    const result = submissions.map((s) => {
      const sub = s.toObject();
      if (!sub.assignment?.isResultPublished) {
        sub.grade = null;
        sub.feedback = "";
        sub.gradedBy = null;
        sub.gradedAt = null;
      }
      return sub;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Save evaluated (annotated) file for a submission
 * @route PUT /api/assignments/:id/submissions/:submissionId/evaluate
 * @access Teacher (own course), Admin
 */
export const saveEvaluatedFile = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const submission = await Submission.findOne({
      _id: req.params.submissionId,
      assignment: assignment._id,
    });

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file provided" });
    }

    // Delete old evaluated file if exists
    if (submission.evaluatedFileUrl) {
      try {
        await deleteFile(submission.evaluatedFileUrl);
      } catch {
        /* best effort */
      }
    }

    const fileUrl = await saveFile(req.file.path);
    submission.evaluatedFileUrl = fileUrl;
    await submission.save();

    res.json({ evaluatedFileUrl: fileUrl });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Toggle evaluated file visibility for student
 * @route PUT /api/assignments/:id/submissions/:submissionId/toggle-evaluated
 * @access Teacher (own course), Admin
 */
export const toggleEvaluatedVisibility = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const submission = await Submission.findOne({
      _id: req.params.submissionId,
      assignment: assignment._id,
    });

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    const { show } = req.body;
    submission.showEvaluatedToStudent = !!show;
    await submission.save();

    res.json({ showEvaluatedToStudent: submission.showEvaluatedToStudent });

    // Non-blocking: notify student when evaluated script becomes visible
    if (show) {
      createNotification({
        recipient: submission.student,
        type: "evaluated_script",
        title: "Evaluated Script Available",
        message: `Your evaluated script for "${assignment.title}" is now available.`,
        link: `/student/courses/${assignment.course}/assignments/${assignment._id}/submit`,
      }).catch(() => {});

      // Also send email
      try {
        const student = await User.findById(submission.student, "name email").lean();
        if (student?.email) {
          const evalLink = `/student/courses/${assignment.course}/assignments/${assignment._id}/submit`;
          sendEmail(
            student.email,
            "Evaluated Script Available",
            `Your evaluated script for "${assignment.title}" is now available.`,
            { name: student.name, link: evalLink },
          ).catch(() => {});
        }
      } catch {
        /* best effort */
      }
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
