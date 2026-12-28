// SPDX-License-Identifier: MIT
/**
 * Quiz Attempt Controller
 * Handles taking a quiz, scoring it, and the results
 */
import Quiz from "../models/quizModel.js";
import QuizAttempt from "../models/quizAttemptModel.js";
import LearningEvent from "../models/learningEventModel.js";
import { inferTopicTagsFromText } from "../services/topicTaggingService.js";
import { normalizeTopicTags } from "../utils/topicTagValidation.js";
import { canAccessCourse, canManageCourse } from "../utils/courseAccess.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";

const isPermutation = (order, length) =>
  Array.isArray(order) &&
  order.length === length &&
  new Set(order).size === length &&
  order.every((n) => Number.isInteger(n) && n >= 0 && n < length);

/**
 * Submit quiz attempt — auto-graded
 * @route POST /api/quizzes/:id/attempt
 * @access Student (enrolled)
 */
export const submitAttempt = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }
    if (!quiz.isPublished) {
      return res.status(400).json({ message: "This quiz is not yet published" });
    }

    // Check enrollment
    const hasAccess = await canAccessCourse(req.user._id, quiz.course, req.user.role);
    if (!hasAccess) {
      return res.status(403).json({ message: "You do not have access to this quiz" });
    }

    // Check if already attempted
    const existingAttempt = await QuizAttempt.findOne({
      quiz: quiz._id,
      student: req.user._id,
    });
    if (existingAttempt) {
      return res
        .status(400)
        .json({ message: "You have already attempted this quiz", attempt: existingAttempt });
    }

    // Enforce schedule window
    const nowCheck = new Date();
    if (quiz.scheduledAt && nowCheck < quiz.scheduledAt) {
      return res.status(400).json({ message: "This quiz is not yet available" });
    }
    if (quiz.availableUntil && nowCheck > quiz.availableUntil) {
      return res.status(400).json({ message: "This quiz is no longer available" });
    }

    const { answers, startedAt, questionOrder, optionOrders } = req.body;
    if (!answers || !Array.isArray(answers)) {
      return res.status(400).json({ message: "answers array is required" });
    }

    // Auto-grade (supports randomized quizzes)
    let score = 0;
    const totalMarks = quiz.questions.length;
    const hasRandomization = !!questionOrder?.length || !!optionOrders?.length;

    // The order comes from the client, so make sure it only reorders the real quiz
    const isValidOrder =
      isPermutation(questionOrder, totalMarks) &&
      Array.isArray(optionOrders) &&
      optionOrders.length === totalMarks &&
      questionOrder.every((q, i) =>
        isPermutation(optionOrders[i], quiz.questions[q].options.length),
      );
    if (hasRandomization && !isValidOrder) {
      return res.status(400).json({ message: "Invalid question order" });
    }

    // One answer per question; repeats would otherwise be scored again
    const positions = answers.map((a) => Number(a?.questionIndex));
    const areValidPositions = positions.every(
      (p) => Number.isInteger(p) && p >= 0 && p < totalMarks,
    );
    if (!areValidPositions || new Set(positions).size !== positions.length) {
      return res.status(400).json({ message: "Each question can be answered once" });
    }

    let gradedAnswers;
    if (hasRandomization) {
      gradedAnswers = answers.map((a) => {
        const shuffledPos = Number(a.questionIndex);
        const shuffledOpt = Number(a.selectedAnswer);
        const origQIdx = questionOrder[shuffledPos];
        const origOptIdx = (optionOrders[shuffledPos] || [])[shuffledOpt];
        if (origQIdx !== undefined && origOptIdx !== undefined) {
          const question = quiz.questions[origQIdx];
          if (question && question.correctAnswer === origOptIdx) score++;
        }
        return {
          questionIndex: origQIdx ?? shuffledPos,
          selectedAnswer: origOptIdx ?? shuffledOpt,
        };
      });
    } else {
      gradedAnswers = answers.map((a) => {
        const qIndex = Number(a.questionIndex);
        const selected = Number(a.selectedAnswer);
        const question = quiz.questions[qIndex];
        if (question && question.correctAnswer === selected) score++;
        return { questionIndex: qIndex, selectedAnswer: selected };
      });
    }

    const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
    const now = new Date();
    const started = startedAt ? new Date(startedAt) : now;
    const timeTaken = Math.round((now - started) / 1000);

    const attempt = await QuizAttempt.create({
      quiz: quiz._id,
      student: req.user._id,
      answers: gradedAnswers,
      score,
      totalMarks,
      percentage,
      startedAt: started,
      completedAt: now,
      timeTaken: Math.max(timeTaken, 0),
      questionOrder: hasRandomization ? questionOrder : [],
      optionOrders: hasRandomization ? optionOrders : [],
    });

    const secondsPerQuestion = Math.max(
      1,
      Math.round(timeTaken / Math.max(1, gradedAnswers.length)),
    );
    const learningEvents = [];

    for (const answer of gradedAnswers) {
      const question = quiz.questions[Number(answer.questionIndex)];
      if (!question) continue;

      let topicTags = normalizeTopicTags(question.topicTags || []);
      if (!topicTags.length) {
        const inference = await inferTopicTagsFromText({
          text: `${question.questionText || ""}\n${question.explanation || ""}`,
          courseId: quiz.course,
          taggedBy: req.user._id,
          namesOnly: true,
        });
        topicTags = inference.tags || [];
      }

      const isCorrect = Number(question.correctAnswer) === Number(answer.selectedAnswer);
      const normalizedScore = isCorrect ? 1 : 0;

      // One result per topic, also when it is tagged with several subtopics
      const byTopic = new Map(topicTags.map((tag) => [tag.topicId, tag]));
      for (const tag of byTopic.values()) {
        learningEvents.push({
          student: req.user._id,
          course: quiz.course,
          topicId: tag.topicId,
          subtopicId: tag.subtopicId || "",
          sourceType: "quiz",
          sourceId: quiz._id,
          questionId: question._id,
          eventType: "question_attempt",
          isCorrect,
          rawScore: normalizedScore,
          normalizedScore,
          difficulty: question.difficulty || "unknown",
          timeSpentSec: secondsPerQuestion,
          attemptNo: 1,
          hintUsed: false,
          explanationViewed: false,
          materialId: null,
          materialType: "",
          materialTopicMatchScore: 0,
          eventTimestamp: now,
          metadata: {
            quizId: quiz._id,
            attemptId: attempt._id,
            questionIndex: Number(answer.questionIndex),
            randomized: hasRandomization,
          },
        });
      }
    }

    if (learningEvents.length) {
      await LearningEvent.insertMany(learningEvents, { ordered: false });
      await refreshTopicMasteryForTopics({
        studentId: req.user._id,
        courseId: quiz.course,
        topicIds: learningEvents.map((event) => event.topicId),
      });
    }

    // Return full quiz with answers for review
    const fullQuiz = quiz.toObject();

    res.status(201).json({
      attempt,
      quiz: fullQuiz,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "You have already attempted this quiz" });
    }
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get all quiz attempts for the current student
 * @route GET /api/quizzes/my-attempts
 * @access Student
 */
export const getMyAttempts = async (req, res) => {
  try {
    const attempts = await QuizAttempt.find({ student: req.user._id })
      .sort({ completedAt: -1 })
      .populate({
        path: "quiz",
        select: "title course totalQuestions createdBy",
        populate: [
          { path: "course", select: "courseNo courseTitle" },
          { path: "createdBy", select: "name" },
        ],
      })
      .lean();

    res.json(attempts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get all student attempts for a quiz
 * @route GET /api/quizzes/:id/results
 * @access Teacher (own course), Admin
 */
export const getQuizResults = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ message: "Quiz not found" });
    }

    const canManage = await canManageCourse(req.user._id, quiz.course, req.user.role);
    if (!canManage) {
      return res.status(403).json({ message: "Access denied" });
    }

    const attempts = await QuizAttempt.find({ quiz: quiz._id })
      .sort({ percentage: -1 })
      .populate("student", "name email idNumber avatar")
      .lean();

    const stats = {
      totalAttempts: attempts.length,
      averageScore: attempts.length
        ? Math.round(attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length)
        : 0,
      highestScore: attempts.length ? Math.max(...attempts.map((a) => a.percentage)) : 0,
      lowestScore: attempts.length ? Math.min(...attempts.map((a) => a.percentage)) : 0,
    };

    res.json({ quiz, attempts, stats });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
