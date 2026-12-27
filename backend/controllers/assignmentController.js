// SPDX-License-Identifier: MIT
/**
 * Assignment Controller
 * Handles CRUD for assignments and publishing their results
 */
import Assignment from "../models/assignmentModel.js";
import Submission from "../models/submissionModel.js";
import { deleteFile, deleteFiles, parseRemovedFiles, saveFile } from "../utils/fileStorage.js";
import { canAccessCourse, canManageCourse } from "../utils/courseAccess.js";
import uploadAttachments from "../utils/uploadAttachments.js";
import { notifyEnrolledStudents } from "../utils/notificationHelper.js";
import {
  removeAssignmentSignals,
  syncAssignmentSignals,
} from "../services/assignmentSignalService.js";
import { parsePagination } from "../utils/validation.js";
import { createResultSheet } from "../services/resultSheetService.js";

// ─── Assignment CRUD ──────────────────────────────────────────────────────────

/**
 * Create assignment
 * @route POST /api/assignments
 * @access Teacher (own course), Admin
 */
export const createAssignment = async (req, res) => {
  try {
    const { courseId, title, description, dueDate, totalMarks, isPublished, allowLateSubmission } =
      req.body;

    if (!courseId || !title) {
      return res.status(400).json({ message: "courseId and title are required" });
    }

    const canManage = await canManageCourse(req.user._id, courseId, req.user.role);
    if (!canManage) {
      return res
        .status(403)
        .json({ message: "You can only create assignments in your own courses" });
    }

    const uploadedAttachments = await uploadAttachments(req.files || []);

    const assignment = await Assignment.create({
      course: courseId,
      createdBy: req.user._id,
      title: title.trim(),
      description: description ? description.trim() : "",
      dueDate: dueDate || undefined,
      totalMarks: totalMarks ? Number(totalMarks) : 100,
      isPublished:
        isPublished !== undefined ? isPublished === "true" || isPublished === true : true,
      allowLateSubmission:
        allowLateSubmission !== undefined
          ? allowLateSubmission === "true" || allowLateSubmission === true
          : true,
      attachments: uploadedAttachments,
    });

    const populated = await Assignment.findById(assignment._id)
      .populate("createdBy", "name email avatar")
      .populate("course", "courseNo courseTitle");

    res.status(201).json(populated);

    // Non-blocking: notify enrolled students
    notifyEnrolledStudents({
      courseId,
      type: "assignment_created",
      title: "New Assignment",
      message: `New assignment "${title.trim()}" has been posted.`,
      link: `/courses/${courseId}/assignments`,
      sendEmailFlag: true,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get assignments for a course (paginated)
 * @route GET /api/assignments/course/:courseId
 * @access Enrolled students, Course teacher, Admin
 */
export const getAssignmentsByCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { page, limit, skip } = parsePagination(req.query);

    const hasAccess = await canAccessCourse(req.user._id, courseId, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({ message: "You do not have access to this course" });
    }

    const filter = { course: courseId, isPublished: true };

    // Teachers/admins also see unpublished
    if (req.user.role === "teacher" || req.user.role === "admin") {
      delete filter.isPublished;
    }

    const [assignments, total] = await Promise.all([
      Assignment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("createdBy", "name email avatar")
        .lean(),
      Assignment.countDocuments(filter),
    ]);

    // For students, attach their submission status
    if (req.user.role === "student") {
      const assignmentIds = assignments.map((a) => a._id);
      const submissions = await Submission.find({
        assignment: { $in: assignmentIds },
        student: req.user._id,
      }).lean();

      const subMap = {};
      submissions.forEach((s) => {
        subMap[s.assignment.toString()] = s;
      });

      assignments.forEach((a) => {
        delete a.resultSheetUrl; // lists every student's marks
        const sub = subMap[a._id.toString()];
        if (sub) {
          if (sub.grade !== null && sub.grade !== undefined) {
            a.submissionStatus = a.isResultPublished ? "graded" : "submitted";
            a.myGrade = a.isResultPublished ? sub.grade : undefined;
          } else {
            a.submissionStatus = "submitted";
          }
        } else {
          a.submissionStatus = "not_submitted";
        }
      });
    }

    res.json({
      assignments,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get single assignment
 * @route GET /api/assignments/:id
 * @access Enrolled students, Course teacher, Admin
 */
export const getAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id)
      .populate("createdBy", "name email avatar")
      .populate("course", "courseNo courseTitle");

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const hasAccess = await canAccessCourse(req.user._id, assignment.course._id, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({ message: "You do not have access to this assignment" });
    }
    if (req.user.role === "student" && !assignment.isPublished) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    // The result sheet lists every student's marks
    if (req.user.role === "student") assignment.resultSheetUrl = undefined;

    res.json(assignment);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Update assignment
 * @route PUT /api/assignments/:id
 * @access Teacher (own course), Admin
 */
export const updateAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "You can only edit assignments in your own courses" });
    }

    const {
      title,
      description,
      dueDate,
      totalMarks,
      isPublished,
      removeAttachments,
      allowLateSubmission,
    } = req.body;

    if (title) assignment.title = title.trim();
    if (description !== undefined) assignment.description = description.trim();
    if (dueDate !== undefined) assignment.dueDate = dueDate || undefined;
    if (totalMarks !== undefined) assignment.totalMarks = Number(totalMarks);
    if (isPublished !== undefined)
      assignment.isPublished = isPublished === "true" || isPublished === true;
    if (allowLateSubmission !== undefined)
      assignment.allowLateSubmission =
        allowLateSubmission === "true" || allowLateSubmission === true;

    // Remove specified attachments
    if (removeAttachments) {
      const toRemove = parseRemovedFiles(removeAttachments);
      // Only this assignment's own files: the list comes from the client
      for (const { fileUrl } of assignment.attachments.filter((a) =>
        toRemove.includes(a.fileUrl),
      )) {
        try {
          await deleteFile(fileUrl);
        } catch {
          /* best effort */
        }
      }
      assignment.attachments = assignment.attachments.filter((a) => !toRemove.includes(a.fileUrl));
    }

    // Upload new attachments
    const newFiles = await uploadAttachments(req.files || []);
    assignment.attachments.push(...newFiles);

    await assignment.save();

    const populated = await Assignment.findById(assignment._id)
      .populate("createdBy", "name email avatar")
      .populate("course", "courseNo courseTitle");

    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Delete assignment (cascade deletes submissions)
 * @route DELETE /api/assignments/:id
 * @access Teacher (own course), Admin
 */
export const deleteAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res
        .status(403)
        .json({ message: "You can only delete assignments in your own courses" });
    }

    // Delete attachment files
    for (const att of assignment.attachments) {
      try {
        await deleteFile(att.fileUrl);
      } catch {
        /* best effort */
      }
    }

    // Delete submission files
    const submissions = await Submission.find({ assignment: assignment._id }).lean();
    await deleteFiles([
      assignment.resultSheetUrl,
      ...submissions.flatMap((sub) => [sub.fileUrl, sub.evaluatedFileUrl]),
    ]);

    // Cascade delete submissions
    await Submission.deleteMany({ assignment: assignment._id });
    await Assignment.findByIdAndDelete(assignment._id);

    res.json({ message: "Assignment and all submissions deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Publish / unpublish result for an assignment
 * @route PUT /api/assignments/:id/publish-result
 * @access Teacher (own course), Admin
 */
export const publishResult = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const { publish } = req.body;
    assignment.isResultPublished = !!publish;
    await assignment.save();

    if (publish) {
      // Can take a while for a large class, so don't keep the teacher waiting
      syncAssignmentSignals(assignment).catch((error) =>
        console.error("[Assignments] Could not update mastery:", error.message),
      );
    } else {
      await removeAssignmentSignals(assignment);
    }

    res.json({
      message: publish ? "Result published" : "Result unpublished",
      isResultPublished: assignment.isResultPublished,
    });

    // Non-blocking: notify enrolled students when result is published
    if (publish) {
      notifyEnrolledStudents({
        courseId: assignment.course,
        type: "result_published",
        title: "Result Published",
        message: `Results for "${assignment.title}" have been published.`,
        link: `/student/my-grades`,
        sendEmailFlag: true,
      }).catch(() => {});
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Generate result sheet PDF for an assignment
 * @route POST /api/assignments/:id/result-sheet
 * @access Teacher (own course), Admin
 */
export const generateResultSheet = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id)
      .populate("course", "courseNo courseTitle")
      .populate("createdBy", "name");

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const canManage = await canManageCourse(req.user._id, assignment.course._id, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const pdfUrl = await saveFile(await createResultSheet(assignment));

    // Store URL on assignment
    const oldSheet = assignment.resultSheetUrl;
    assignment.resultSheetUrl = pdfUrl;
    await assignment.save();
    await deleteFiles([oldSheet]);

    res.json({ resultSheetUrl: pdfUrl });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
