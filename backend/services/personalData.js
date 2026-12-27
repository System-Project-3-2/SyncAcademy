// SPDX-License-Identifier: MIT
/**
 * Deletes everything about one person.
 *
 * What a teacher made for a course is not personal data of the students who use it, so
 * it stays: courses, materials, quizzes and assignments get a new owner, and notices
 * stay without a name.
 */
import Announcement from "../models/announcementModel.js";
import Assignment from "../models/assignmentModel.js";
import ChatSession from "../models/chatSessionModel.js";
import Course from "../models/courseModel.js";
import CourseInvitation from "../models/courseInvitationModel.js";
import Discussion from "../models/discussionModel.js";
import Enrollment from "../models/enrollmentModel.js";
import Event from "../models/eventModel.js";
import EventMark from "../models/eventMarkModel.js";
import EventRegistration from "../models/eventRegistrationModel.js";
import Feedback from "../models/feedbackModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import Notification from "../models/notificationModel.js";
import Quiz from "../models/quizModel.js";
import QuizAttempt from "../models/quizAttemptModel.js";
import SearchHistory from "../models/searchHistoryModel.js";
import Submission from "../models/submissionModel.js";
import SyntheticLearner from "../models/syntheticLearnerModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import User from "../models/userModel.js";
import { attachmentUrls, deleteFiles } from "../utils/fileStorage.js";

/** Records that belong to one person, and the field that says to whom. */
const OWN_RECORDS = [
  [Enrollment, "student"],
  [Submission, "student"],
  [QuizAttempt, "student"],
  [LearningEvent, "student"],
  [TopicMastery, "student"],
  [EventRegistration, "student"],
  [EventMark, "student"],
  [Feedback, "student"],
  [SyntheticLearner, "student"],
  [ChatSession, "user"],
  [SearchHistory, "user"],
  [Notification, "recipient"],
  [CourseInvitation, "from"],
  [CourseInvitation, "to"],
  [Discussion, "author"],
];

/** Records that outlive the person: course content, and what they wrote below it. */
const OTHER_REFERENCES = [
  [Course, "createdBy"],
  [Course, "coTeachers"],
  [Material, "uploadedBy"],
  [Quiz, "createdBy"],
  [Assignment, "createdBy"],
  [Event, "createdBy"],
  [Event, "courses.teacher"],
  [EventMark, "teacher"],
  [Announcement, "comments.user"],
  [Announcement, "comments.replies.user"],
  [Discussion, "votes.user"],
  [Discussion, "replies.user"],
  [Discussion, "replies.votes.user"],
  [Discussion, "replies.subReplies.user"],
];

// Other people's records should not look as if someone had just changed them
const QUIETLY = { timestamps: false };

/** Files that hold the person's work or name. */
const findFiles = async (person, avatar) => {
  const submissions = await Submission.find({ student: person })
    .select("assignment fileUrl evaluatedFileUrl")
    .lean();
  const discussions = await Discussion.find({
    $or: [{ author: person }, { "replies.user": person }],
  }).lean();
  // A result sheet lists every student of the course. The teacher can make a new one.
  const sheets = await Assignment.find({
    resultSheetUrl: { $nin: [null, ""] },
    $or: [
      { _id: { $in: submissions.map(({ assignment }) => assignment) } },
      { course: { $in: await Enrollment.distinct("course", { student: person }) } },
    ],
  })
    .select("resultSheetUrl")
    .lean();

  const isTheirs = (id) => String(id) === String(person);
  return {
    sheetIds: sheets.map(({ _id }) => _id),
    urls: [
      avatar,
      ...submissions.flatMap((s) => [s.fileUrl, s.evaluatedFileUrl]),
      ...sheets.map(({ resultSheetUrl }) => resultSheetUrl),
      ...discussions.flatMap((discussion) =>
        isTheirs(discussion.author)
          ? attachmentUrls(discussion)
          : discussion.replies.filter((r) => isTheirs(r.user)).flatMap(attachmentUrls),
      ),
    ],
  };
};

/** Give the person's teaching content to a co-teacher, or else to the administrator. */
const handOver = async (person, admin) => {
  await Course.updateMany({ coTeachers: person }, { $pull: { coTeachers: person } }, QUIETLY);
  for (const course of await Course.find({ createdBy: person }).select("coTeachers").lean()) {
    const coTeacher = await User.findOne({ _id: { $in: course.coTeachers || [] } })
      .select("_id")
      .lean();
    const update = coTeacher
      ? { createdBy: coTeacher._id, $pull: { coTeachers: coTeacher._id } }
      : { createdBy: admin };
    await Course.updateOne({ _id: course._id }, update, QUIETLY);
  }

  const ownerOf = async (filter) =>
    (await Course.findOne(filter).select("createdBy").lean())?.createdBy || admin;

  for (const courseNo of await Material.distinct("courseNo", { uploadedBy: person })) {
    const uploadedBy = await ownerOf({ courseNo });
    await Material.updateMany({ uploadedBy: person, courseNo }, { uploadedBy }, QUIETLY);
  }
  for (const model of [Quiz, Assignment]) {
    for (const course of await model.distinct("course", { createdBy: person })) {
      const createdBy = await ownerOf({ _id: course });
      await model.updateMany({ createdBy: person, course }, { createdBy }, QUIETLY);
    }
  }

  const events = await Event.find({ $or: [{ createdBy: person }, { "courses.teacher": person }] });
  for (const event of events) {
    for (const entry of event.courses) {
      if (entry.teacher.equals(person)) entry.teacher = await ownerOf({ _id: entry.course });
    }
    // Only teachers can manage events, so an examiner is better than the administrator
    if (event.createdBy.equals(person)) event.createdBy = event.courses[0]?.teacher || admin;
    await event.save(QUIETLY);
  }
  for (const course of await EventMark.distinct("course", { teacher: person })) {
    const teacher = await ownerOf({ _id: course });
    await EventMark.updateMany({ teacher: person, course }, { teacher }, QUIETLY);
  }
};

/** Remove what the person wrote below notices and discussions of others. */
const removePosts = async (person) => {
  const theirs = { user: person };
  const pull = (model, found, path) =>
    model.updateMany({ [found]: person }, { $pull: { [path]: theirs } }, QUIETLY);

  await pull(Announcement, "comments.user", "comments");
  await pull(Announcement, "comments.replies.user", "comments.$[].replies");
  await pull(Discussion, "replies.user", "replies");
  await pull(Discussion, "votes.user", "votes");
  await pull(Discussion, "replies.votes.user", "replies.$[].votes");
  await pull(Discussion, "replies.subReplies.user", "replies.$[].subReplies");
};

/** Remove notifications of others that begin with the name, such as "Ada replied to …". */
const removeMentions = async (name) => {
  const begin = `${name} `;
  await Notification.deleteMany({
    type: { $in: ["comment", "course_invite", "event_invite"] },
    $expr: { $eq: [{ $indexOfCP: ["$message", begin] }, 0] },
  });
};

/**
 * Delete a person's account, if it still exists, and everything about them.
 * If it stops halfway, it can be run again: the account goes last.
 *
 * @param {ObjectId} person
 * @param {ObjectId} admin - Gets courses that have no co-teacher
 * @returns {Promise<{filesNotDeleted: number}>}
 */
export const erasePerson = async (person, admin) => {
  const account = await User.findById(person).select("name avatar").lean();
  const { sheetIds, urls } = await findFiles(person, account?.avatar);

  await handOver(person, admin);
  await removePosts(person);
  if (account?.name) await removeMentions(account.name);
  await Assignment.updateMany({ _id: { $in: sheetIds } }, { resultSheetUrl: "" }, QUIETLY);

  // Before the records, because those say which files there are
  const filesNotDeleted = await deleteFiles(urls);
  for (const [model, field] of OWN_RECORDS) await model.deleteMany({ [field]: person });
  await User.deleteOne({ _id: person });
  return { filesNotDeleted };
};

/** Ids of people whose account is gone while something about them is left. */
export const findDeletedPeople = async () => {
  const ids = new Map();
  for (const [model, field] of [...OWN_RECORDS, ...OTHER_REFERENCES]) {
    for (const id of await model.distinct(field)) if (id) ids.set(String(id), id);
  }
  for (const id of await User.distinct("_id")) ids.delete(String(id));
  return [...ids.values()];
};
