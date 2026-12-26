// SPDX-License-Identifier: MIT
/** Saves a synthetic dataset in the database, and removes it again. */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import { MASTERY_VERSION } from "../config/masteryConfig.js";
import Announcement from "../models/announcementModel.js";
import Assignment from "../models/assignmentModel.js";
import ChatSession from "../models/chatSessionModel.js";
import Course from "../models/courseModel.js";
import CourseInvitation from "../models/courseInvitationModel.js";
import Discussion from "../models/discussionModel.js";
import Enrollment from "../models/enrollmentModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import MaterialChunk from "../models/materialChunkModel.js";
import Notification from "../models/notificationModel.js";
import Quiz from "../models/quizModel.js";
import QuizAttempt from "../models/quizAttemptModel.js";
import SearchHistory from "../models/searchHistoryModel.js";
import Submission from "../models/submissionModel.js";
import SyntheticDataset from "../models/syntheticDatasetModel.js";
import SyntheticLearner from "../models/syntheticLearnerModel.js";
import TopicAlias from "../models/topicAliasModel.js";
import TopicMastery from "../models/topicMasteryModel.js";
import TopicTaxonomy from "../models/topicTaxonomyModel.js";
import User from "../models/userModel.js";
import { predictFromEvents } from "../services/ktModelService.js";
import { createChunks } from "../services/materialChunks.js";
import { forgetMaterial } from "../services/retrieval/index.js";
import { deleteFile } from "../utils/fileStorage.js";
import { toMasteryRecord } from "../utils/ktSignalSync.js";
import { toScoredEvent } from "./dataset.js";
import { storeMaterialFile } from "./files.js";
import { SYNTHETIC_DOMAIN, syntheticEmailPattern } from "./labels.js";
import { TOPICS } from "./topics.js";

const BATCH = 2000;

export const toNamespace = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-");

const topicNames = new Map(TOPICS.map(({ topicId, name }) => [topicId, name]));

/** Save in parts, so a large dataset fits in memory. */
const createBatchWriter = (model) => {
  let waiting = [];
  let saved = 0;
  const flush = async () => {
    if (waiting.length) await model.insertMany(waiting, { ordered: false });
    saved += waiting.length;
    waiting = [];
    return saved;
  };
  return {
    add: async (documents) => {
      waiting.push(...documents);
      if (waiting.length >= BATCH) await flush();
    },
    flush,
  };
};

/** Make chunks for the materials, or explain why that isn't possible right now. */
const embedMaterials = async (texts) => {
  const chunksOf = new Map();
  try {
    // Courses share topics, so the same text is embedded only once
    for (const text of new Set(texts)) {
      chunksOf.set(text, await createChunks({ pages: [text], pageType: null }));
    }
    return { chunksOf, searchProblem: null };
  } catch (error) {
    return { chunksOf: new Map(), searchProblem: error.message };
  }
};

const buildAccounts = ({ role, count, namespace, password, idFor }) =>
  Array.from({ length: count }, (_, i) => ({
    _id: idFor(`${role}/${i}`),
    name: `Synthetic ${role === "teacher" ? "Teacher" : "Student"} ${i + 1}`,
    email: `${namespace}-${role}-${String(i + 1).padStart(role === "teacher" ? 3 : 4, "0")}@${SYNTHETIC_DOMAIN}`,
    password,
    role,
    isVerified: true,
  }));

const writeDataset = async ({ dataset, namespace, password, realFiles, endDate, idFor, urls }) => {
  const { sizes, courses, learners, seed } = dataset;
  const metadata = { synthetic: true, namespace, seed };

  const { chunksOf, searchProblem } = await embedMaterials(
    courses.flatMap((course) => course.materials.map((m) => m.paragraphs.join("\n"))),
  );

  const accounts = { namespace, password: await bcrypt.hash(password, 10), idFor };
  const teachers = buildAccounts({ ...accounts, role: "teacher", count: sizes.teachers });
  const students = buildAccounts({ ...accounts, role: "student", count: sizes.students });
  await User.insertMany([...teachers, ...students]);

  let chunkCount = 0;
  for (const [c, course] of courses.entries()) {
    const teacher = teachers[course.teacher]._id;
    const courseId = idFor(`course/${c}`);
    const courseNo = `${namespace.toUpperCase()}-${String(c + 1).padStart(3, "0")}`;
    const courseTitle = `Synthetic Course ${c + 1}`;
    const tagWith = (topicId) => [{ topicId, confidence: 1, source: "seed", taggedBy: teacher }];

    await Course.create({
      _id: courseId,
      courseNo,
      courseTitle,
      courseCode: String(courseId).slice(0, 12).toUpperCase(),
      description: `Auto-generated synthetic course ${c + 1}. Its students and results are not real.`,
      department: "Synthetic Studies",
      semester: "Synthetic",
      createdBy: teacher,
    });
    await TopicTaxonomy.insertMany(
      course.topics.map((topicId) => ({
        course: courseId,
        unitId: "synthetic",
        unitName: "Synthetic topics",
        topicId,
        topicName: topicNames.get(topicId),
        slug: topicId,
      })),
    );

    for (const [m, material] of course.materials.entries()) {
      const _id = idFor(`course/${c}/material/${m}`);
      const extension = material.type === "Slides" ? "pptx" : "pdf";
      const fileName = `synthetic-${material.topicId}-${m + 1}.${extension}`;
      let fileUrl = `https://example.com/${namespace}/${courseNo}/${fileName}`;
      if (realFiles) {
        fileUrl = await storeMaterialFile(material);
        urls.push(fileUrl);
      }
      const textContent = material.paragraphs.join("\n");
      await Material.create({
        _id,
        title: material.title,
        courseTitle,
        courseNo,
        type: material.type,
        fileUrl,
        originalFileName: fileName,
        textContent,
        topicTags: tagWith(material.topicId),
        uploadedBy: teacher,
      });
      const chunks = chunksOf.get(textContent) || [];
      await MaterialChunk.insertMany(chunks.map((chunk) => ({ materialId: _id, ...chunk })));
      forgetMaterial(_id);
      chunkCount += chunks.length;
    }

    await Quiz.insertMany(
      course.quizzes.map(({ questions }, q) => ({
        _id: idFor(`course/${c}/quiz/${q}`),
        course: courseId,
        createdBy: teacher,
        title: `Synthetic Quiz ${q + 1} - ${courseNo}`,
        description: "Auto-generated. Recorded answers to it are synthetic.",
        isPublished: true,
        totalQuestions: questions.length,
        questions: questions.map(({ topicId, ...question }, i) => ({
          _id: idFor(`course/${c}/quiz/${q}/question/${i}`),
          ...question,
          sourceChunk: question.explanation,
          topicTags: tagWith(topicId),
        })),
      })),
    );
  }

  const enrollments = createBatchWriter(Enrollment);
  const events = createBatchWriter(LearningEvent);
  const mastery = createBatchWriter(TopicMastery);
  const truths = createBatchWriter(SyntheticLearner);

  for (const [s, learner] of learners.entries()) {
    const student = students[s]._id;
    for (const { course: c, results, truth } of learner.enrollments) {
      const course = idFor(`course/${c}`);
      const documents = results.map((result) => {
        const isQuiz = result.quiz !== undefined;
        const quizName = `course/${c}/quiz/${result.quiz}`;
        return {
          ...toScoredEvent(result, endDate),
          student,
          course,
          sourceId: isQuiz ? idFor(quizName) : null,
          questionId: isQuiz ? idFor(`${quizName}/question/${result.question}`) : null,
          metadata,
        };
      });
      await enrollments.add([{ student, course, status: "active" }]);
      await events.add(documents);
      await truths.add([
        {
          namespace,
          student,
          course,
          ability: learner.ability,
          learningRate: learner.learningRate,
          topics: truth,
        },
      ]);
      await mastery.add(
        [...new Set(documents.map((event) => event.topicId))].map((topicId) =>
          toMasteryRecord({
            student,
            course,
            topicId,
            prediction: predictFromEvents(documents.filter((e) => e.topicId === topicId)),
          }),
        ),
      );
    }
  }

  await truths.flush();
  return {
    summary: {
      teachers: teachers.length,
      students: students.length,
      courses: courses.length,
      materials: courses.length * sizes.materialsPerCourse,
      materialChunks: chunkCount,
      quizzes: courses.length * sizes.quizzesPerCourse,
      enrollments: await enrollments.flush(),
      learningEvents: await events.flush(),
      topicMasteryRecords: await mastery.flush(),
    },
    searchProblem,
    sampleAccounts: { teacher: teachers[0].email, student: students[0].email, password },
  };
};

/**
 * @param {object} input
 * @param {object} input.dataset - From buildDataset()
 * @param {boolean} [input.realFiles] - Store a PDF or PowerPoint file for each material
 * @param {Date} [input.endDate] - When the newest results happened
 */
export const saveDataset = async ({
  dataset,
  namespace,
  password,
  realFiles = false,
  endDate = new Date(),
}) => {
  const taken =
    (await SyntheticDataset.exists({ namespace })) ||
    (await User.exists({ email: syntheticEmailPattern(namespace) }));
  if (taken) {
    throw Object.assign(
      new Error(`Namespace '${namespace}' already exists. Please use a different namespace.`),
      { status: 400 },
    );
  }

  /** The same namespace and name always give the same id. */
  const idFor = (name) =>
    new mongoose.Types.ObjectId(
      crypto.createHash("sha256").update(`${namespace}:${name}`).digest("hex").slice(0, 24),
    );
  // Saved first. Its unique namespace stops a second run with the same name.
  const { seed, generatorVersion, sizes, checksum } = dataset;
  await SyntheticDataset.create({
    namespace,
    seed,
    generatorVersion,
    masteryVersion: MASTERY_VERSION,
    sizes,
    checksum,
    endDate,
  });

  const urls = [];
  try {
    return await writeDataset({
      dataset,
      namespace,
      password,
      realFiles,
      endDate,
      idFor,
      urls,
    });
  } catch (error) {
    await removeDataset(namespace).catch((cleanupError) => {
      console.error(`[Synthetic] '${namespace}' was left incomplete:`, cleanupError.message);
    });
    await deleteFiles(urls); // also those whose material wasn't saved
    throw error;
  }
};

const deleteFiles = async (urls) => {
  let deleted = 0;
  for (const url of new Set(urls.filter(Boolean))) {
    if (url.startsWith("https://example.com/")) continue; // a placeholder
    await deleteFile(url).then(
      () => (deleted += 1),
      () => {},
    );
  }
  return deleted;
};

/** Delete a dataset, and whatever its accounts did on the site. */
export const removeDataset = async (namespace) => {
  const users = await User.find({ email: syntheticEmailPattern(namespace) })
    .select("_id role")
    .lean();
  const user = { $in: users.map(({ _id }) => _id) };
  const teacher = { $in: users.filter(({ role }) => role === "teacher").map(({ _id }) => _id) };

  const courses = await Course.find({ createdBy: teacher }).select("_id courseNo").lean();
  const course = { $in: courses.map(({ _id }) => _id) };
  const idsOf = async (model, filter) => ({ $in: await model.distinct("_id", filter) });
  const quiz = await idsOf(Quiz, { course });
  const assignment = await idsOf(Assignment, { course });

  const ownMaterials = {
    $or: [{ uploadedBy: teacher }, { courseNo: { $in: courses.map((c) => c.courseNo) } }],
  };
  const ownSubmissions = { $or: [{ student: user }, { assignment }] };
  const materials = await Material.find(ownMaterials).select("fileUrl").lean();
  const submissions = await Submission.find(ownSubmissions).select("fileUrl").lean();
  const materialId = { $in: materials.map(({ _id }) => _id) };

  const remove = async (model, filter) => (await model.deleteMany(filter)).deletedCount;
  const byStudentOrCourse = { $or: [{ student: user }, { course }] };

  const summary = {
    materialChunks: await remove(MaterialChunk, { materialId }),
    materials: await remove(Material, ownMaterials),
    quizAttempts: await remove(QuizAttempt, { $or: [{ student: user }, { quiz }] }),
    quizzes: await remove(Quiz, { course }),
    enrollments: await remove(Enrollment, byStudentOrCourse),
    learningEvents: await remove(LearningEvent, byStudentOrCourse),
    topicMasteryRecords: await remove(TopicMastery, byStudentOrCourse),
    topics: await remove(TopicTaxonomy, { course }),
  };
  await remove(SyntheticLearner, { namespace });
  await remove(Submission, ownSubmissions);
  for (const model of [Announcement, Assignment, CourseInvitation, Discussion, TopicAlias]) {
    await remove(model, { course });
  }
  await remove(Notification, { recipient: user });
  await remove(ChatSession, { user });
  await remove(SearchHistory, { user });

  summary.courses = await remove(Course, { _id: course });
  // Last, because the accounts are how an interrupted clean-up finds the rest
  summary.users = await remove(User, { _id: user });
  await remove(SyntheticDataset, { namespace });
  for (const { _id } of materials) forgetMaterial(_id);
  summary.files = await deleteFiles([...materials, ...submissions].map(({ fileUrl }) => fileUrl));
  return summary;
};
