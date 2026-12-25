// SPDX-License-Identifier: MIT
import Feedback from "../models/feedbackModel.js";
import { parsePagination } from "../utils/validation.js";
import User from "../models/userModel.js";
import { sendEmail } from "../utils/sendEmail.js";
import { createNotification } from "../utils/notificationHelper.js";

/**
 * Get all teachers (for private feedback dropdown)
 * @route GET /api/feedbacks/teachers
 * @access Student
 */
export const getTeachers = async (req, res) => {
  try {
    const teachers = await User.find({ role: "teacher", isVerified: true })
      .select("name email avatar")
      .sort("name");
    res.json(teachers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createFeedback = async (req, res) => {
  try {
    const { title, message, category, targetTeacher } = req.body;

    const isPrivate = category === "Private Feedback";

    if (isPrivate && !targetTeacher) {
      return res.status(400).json({ message: "Please select a teacher for private feedback" });
    }

    if (isPrivate) {
      const teacher = await User.findOne({ _id: targetTeacher, role: "teacher" });
      if (!teacher) {
        return res.status(400).json({ message: "Selected teacher not found" });
      }
    }

    const studentFeedback = {
      student: req.user._id,
      title,
      message,
      category,
      isPrivate,
      ...(isPrivate && { targetTeacher }),
    };

    const feedback = await Feedback.create(studentFeedback);
    res.status(201).json(feedback);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// STUDENT: View own feedbacks with optional pagination
export const getMyFeedbacks = async (req, res) => {
  try {
    const { page, limit, status, sort = "-createdAt" } = req.query;
    const filter = { student: req.user._id };
    if (status && status !== "all") filter.status = status;

    // If no pagination params, return all (backward compatible)
    if (!page && !limit) {
      const feedbacks = await Feedback.find(filter).sort(sort);
      return res.json(feedbacks);
    }

    const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);
    const total = await Feedback.countDocuments(filter);

    const feedbacks = await Feedback.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    res.json({
      data: feedbacks,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


//view all feedbacks with optional pagination - ADMIN/Teacher
export const getAllFeedbacks = async (req, res) => {
  try {
    const { page, limit, status, category, sort = "-createdAt" } = req.query;
    const filter = {};
    if (status && status !== "all") filter.status = status;
    if (category && category !== "all") filter.category = category;

    // Teachers: see non-private + private feedbacks targeted to them
    // Admins: see non-private only (private is between student and teacher only)
    if (req.user.role === "teacher") {
      filter.$or = [
        { isPrivate: { $ne: true } },
        { isPrivate: true, targetTeacher: req.user._id },
      ];
    } else if (req.user.role === "admin") {
      filter.isPrivate = { $ne: true };
    }

    // If no pagination params, return all (backward compatible)
    if (!page && !limit) {
      const feedbacks = await Feedback.find(filter)
        .populate("student", "name email")
        .populate("respondedBy", "name email")
        .populate("targetTeacher", "name email")
        .sort(sort);
      return res.json(feedbacks);
    }

    const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query);
    const total = await Feedback.countDocuments(filter);

    const feedbacks = await Feedback.find(filter)
      .populate("student", "name email")
      .populate("respondedBy", "name email")
      .populate("targetTeacher", "name email")
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    res.json({
      data: feedbacks,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


export const respondToFeedback = async (req, res) => {
  try {
    const { response } = req.body;

    const feedback = await Feedback.findById(req.params.id);
    if (!feedback) {
      return res.status(404).json({ message: "Feedback not found" });
    }
    if (feedback.isPrivate && String(feedback.targetTeacher) !== String(req.user._id)) {
      return res.status(403).json({ message: "This feedback was sent to another teacher" });
    }

    feedback.response = response;
    feedback.status = "resolved";
    feedback.resolvedAt = new Date();
    feedback.respondedBy = req.user._id;

    await feedback.save();

    // Send email notification to the student (non-blocking)
    try {
      const student = await User.findById(feedback.student);
      if (student && student.email) {
        const emailSubject = `Feedback Response: ${feedback.title}`;
        const emailBody = `Your feedback titled "${feedback.title}" has been responded to.\n\nResponse:\n${response}`;
        await sendEmail(student.email, emailSubject, emailBody, { name: student.name, link: "/student/feedbacks" });
      }
    } catch (emailError) {
      // Non-critical: email notification is best-effort
      console.warn("[INFO] Feedback email notification skipped:", emailError.message);
    }

    // In-app notification
    createNotification({
      recipient: feedback.student,
      type: "feedback_response",
      title: "Feedback Responded",
      message: `Your feedback "${feedback.title}" has been responded to.`,
      link: `/student/feedbacks`,
    }).catch(() => {});

    res.json(feedback);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
