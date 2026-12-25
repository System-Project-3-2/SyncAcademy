// SPDX-License-Identifier: MIT
import Assignment from "../models/assignmentModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Submission from "../models/submissionModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import { inferTopicTagsFromText } from "./topicTaggingService.js";
import { clamp01 } from "../utils/ktMasteryEngine.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";

const EVENT_TYPE = "assignment_attempt";

/**
 * Assignment grades feed the student's mastery scores and recommendations.
 * That must only happen while the result is published, or those would give
 * the grade away early.
 */

const recordGrade = async (assignment, submission) => {
  const { tags, candidates } = await inferTopicTagsFromText({
    text: [assignment.title, assignment.description, submission.textContent]
      .filter(Boolean)
      .join("\n"),
    courseId: assignment.course,
    taggedBy: submission.gradedBy,
  });
  if (!tags.length) return;

  const normalizedScore = clamp01(
    submission.grade / Math.max(1, Number(assignment.totalMarks || 100)),
  );

  await LearningEvent.bulkWrite(
    tags.map((tag) => {
      const key = {
        student: submission.student,
        course: assignment.course,
        topicId: tag.topicId,
        sourceId: assignment._id,
        eventType: EVENT_TYPE,
      };
      return {
        updateOne: {
          filter: key,
          update: {
            $set: {
              ...key,
              subtopicId: tag.subtopicId || "",
              sourceType: "assignment",
              questionId: null,
              isCorrect: normalizedScore >= 0.5,
              rawScore: submission.grade,
              normalizedScore,
              difficulty: "medium",
              timeSpentSec: 0,
              responseLatencySec: 0,
              attemptNo: 1,
              hintUsed: false,
              explanationViewed: false,
              materialId: null,
              materialType: "",
              materialTopicMatchScore: 0,
              eventTimestamp: submission.gradedAt || new Date(),
              metadata: {
                assignmentId: assignment._id,
                submissionId: submission._id,
                graderId: submission.gradedBy,
                inferenceCandidates: candidates,
              },
            },
          },
          upsert: true,
        },
      };
    }),
    { ordered: false },
  );

  await refreshTopicMasteryForTopics({
    studentId: submission.student,
    courseId: assignment.course,
    topicIds: tags.map((tag) => tag.topicId),
  });
};

/** Remove an assignment's effect on mastery, and rebuild what is left without it. */
export const removeAssignmentSignals = async (assignment) => {
  const filter = { sourceId: assignment._id, eventType: EVENT_TYPE };
  const affected = await LearningEvent.aggregate([
    { $match: filter },
    { $group: { _id: { student: "$student", topicId: "$topicId" } } },
  ]);
  await LearningEvent.deleteMany(filter);

  for (const {
    _id: { student, topicId },
  } of affected) {
    // Start again: the stored score was smoothed from values that included the grade
    await TopicMastery.deleteOne({ student, course: assignment.course, topicId });
    if (await LearningEvent.exists({ student, course: assignment.course, topicId })) {
      await refreshTopicMasteryForTopics({
        studentId: student,
        courseId: assignment.course,
        topicIds: [topicId],
      });
    }
  }
};

/**
 * Record grades once their result is published.
 * @param {object} assignment
 * @param {object} [onlySubmission] - Limit to one submission, for a regrade
 */
export const syncAssignmentSignals = async (assignment, onlySubmission) => {
  const isPublished = () => Assignment.exists({ _id: assignment._id, isResultPublished: true });
  const submissions = onlySubmission
    ? [onlySubmission]
    : await Submission.find({ assignment: assignment._id, grade: { $ne: null } });

  for (const submission of submissions) {
    if (!(await isPublished())) break;
    await recordGrade(assignment, submission);
  }

  // The result may have been unpublished while this was running
  if (!(await isPublished())) await removeAssignmentSignals(assignment);
};
