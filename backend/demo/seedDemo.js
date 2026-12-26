// SPDX-License-Identifier: MIT
/**
 * Fills an empty database with the demo course. Running it again resets the demo.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { finished } from "node:stream/promises";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import PDFDocument from "pdfkit";

import Announcement from "../models/announcementModel.js";
import Assignment from "../models/assignmentModel.js";
import Course from "../models/courseModel.js";
import Enrollment from "../models/enrollmentModel.js";
import Event from "../models/eventModel.js";
import EventRegistration from "../models/eventRegistrationModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import MaterialChunk from "../models/materialChunkModel.js";
import Quiz from "../models/quizModel.js";
import QuizAttempt from "../models/quizAttemptModel.js";
import Submission from "../models/submissionModel.js";
import TopicTaxonomy from "../models/topicTaxonomyModel.js";
import User from "../models/userModel.js";
import { createChunks, readMaterialFile } from "../services/materialChunks.js";
import { deleteFile, saveFile } from "../utils/fileStorage.js";
import { refreshTopicMasteryForTopics } from "../utils/ktSignalSync.js";
import {
  COMPLETED_QUIZ,
  DEMO_COURSE,
  DEMO_PASSWORD,
  DEMO_TOPICS,
  DEMO_USERS,
  OPEN_QUIZ,
} from "./demoCourse.js";

const MARKER = "demoseed";
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (days) => new Date(Date.now() + days * DAY);

/** The same name always gives the same ID, so links to the demo survive a reset. */
const demoId = (name) =>
  new mongoose.Types.ObjectId(
    crypto.createHash("sha256").update(`demo:${name}`).digest("hex").slice(0, 24),
  );

const dataCollections = async (db) =>
  (await db.listCollections({}, { nameOnly: true }).toArray())
    .map(({ name }) => name)
    .filter((name) => !name.startsWith("system.") && name !== MARKER);

/** Throw unless the database is empty, or holds nothing but an earlier demo. */
const requireSafeDatabase = async (db) => {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "The demo accounts have a public password, so they can't be added when NODE_ENV=production.",
    );
  }

  const isDemo = await db.collection(MARKER).findOne({});
  if (isDemo) {
    const emails = Object.values(DEMO_USERS).map((user) => user.email);
    const others = await User.countDocuments({ email: { $nin: emails } });
    if (!others) return;
    throw new Error(
      `This demo database now has ${others} other account(s). Nothing was changed. Use an empty database.`,
    );
  }

  for (const name of await dataCollections(db)) {
    if (await db.collection(name).findOne({})) {
      throw new Error(
        `The database "${db.databaseName}" already holds data (in "${name}"). Nothing was changed. Use an empty database.`,
      );
    }
  }
};

const clearDemo = async (db) => {
  const records = [...(await Material.find().lean()), ...(await Submission.find().lean())];
  for (const { fileUrl } of records) {
    if (fileUrl) await deleteFile(fileUrl).catch(() => {});
  }
  for (const name of await dataCollections(db)) await db.collection(name).deleteMany({});
};

const readNotes = (file) => {
  const text = fs
    .readFileSync(new URL(`./corpus/${file}`, import.meta.url), "utf8")
    .replace(/\r\n/g, "\n");
  const [heading, ...body] = text.split("\n");
  return { title: heading.replace(/^#\s*/, "").trim(), text: body.join("\n").trim() };
};

/** Make the PDF of a topic, and read it back the way an uploaded file is read. */
const createPdf = async ({ title, text }) => {
  const tempPath = path.join(os.tmpdir(), `demo-${crypto.randomUUID()}.pdf`);
  const doc = new PDFDocument({ margin: 60, info: { Title: title } });
  const output = doc.pipe(fs.createWriteStream(tempPath));
  doc.font("Helvetica-Bold").fontSize(20).text(title).moveDown();
  doc.font("Helvetica").fontSize(12).text(text, { lineGap: 3 });
  doc.end();
  await finished(output);
  return { tempPath, document: await readMaterialFile(tempPath, ".pdf") };
};

/** Embed every chunk, or explain why that isn't possible right now. */
const embedNotes = async (notes) => {
  const chunks = [];
  try {
    for (const { topicId, title, document } of notes) {
      for (const chunk of await createChunks(document)) chunks.push({ topicId, ...chunk });
      console.log(`  Prepared for search: ${title}`);
    }
    return { chunks, searchProblem: null };
  } catch (error) {
    return { chunks: [], searchProblem: error.message };
  }
};

const buildQuiz = ({ title, description, questions }, courseId, teacherId) => ({
  _id: demoId(title),
  course: courseId,
  createdBy: teacherId,
  title,
  description,
  isPublished: true,
  totalQuestions: questions.length,
  questions: questions.map(({ topicId, ...question }, index) => ({
    _id: demoId(`${title} ${index}`),
    ...question,
    topicTags: [{ topicId, confidence: 1, source: "seed", taggedBy: teacherId }],
  })),
});

/** Record an attempt with the same fields as a submitted quiz. */
const recordAttempt = async (quiz, chosen, studentId) => {
  const secondsPerQuestion = 40;
  const completedAt = daysFromNow(-1);
  const isCorrect = quiz.questions.map((question, i) => question.correctAnswer === chosen[i]);
  const score = isCorrect.filter(Boolean).length;

  const attempt = await QuizAttempt.create({
    _id: demoId("attempt"),
    quiz: quiz._id,
    student: studentId,
    answers: chosen.map((selectedAnswer, questionIndex) => ({ questionIndex, selectedAnswer })),
    score,
    totalMarks: chosen.length,
    percentage: Math.round((score / chosen.length) * 100),
    startedAt: new Date(completedAt.getTime() - chosen.length * secondsPerQuestion * 1000),
    completedAt,
    timeTaken: chosen.length * secondsPerQuestion,
  });

  await LearningEvent.insertMany(
    quiz.questions.map((question, i) => ({
      student: studentId,
      course: quiz.course,
      topicId: question.topicTags[0].topicId,
      sourceType: "quiz",
      sourceId: quiz._id,
      questionId: question._id,
      eventType: "question_attempt",
      isCorrect: isCorrect[i],
      rawScore: Number(isCorrect[i]),
      normalizedScore: Number(isCorrect[i]),
      difficulty: question.difficulty,
      timeSpentSec: secondsPerQuestion,
      eventTimestamp: completedAt,
      // Marked, so demo activity is never mistaken for research data
      metadata: { demo: true, quizId: quiz._id, attemptId: attempt._id, questionIndex: i },
    })),
  );
  await refreshTopicMasteryForTopics({
    studentId,
    courseId: quiz.course,
    topicIds: quiz.questions.map((question) => question.topicTags[0].topicId),
  });
};

/**
 * @returns {Promise<{materials: number, chunks: number, searchProblem: string|null}>}
 */
export const seedDemo = async () => {
  const { db } = mongoose.connection;
  await requireSafeDatabase(db);

  // Slow or unreliable work comes first, so a failure can't leave half a demo
  const notes = [];
  for (const topic of DEMO_TOPICS) {
    const note = readNotes(topic.file);
    notes.push({ ...topic, title: note.title, ...(await createPdf(note)) });
  }
  const { chunks, searchProblem } = await embedNotes(notes);
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Marked before anything is written, so an interrupted run can be repeated
  await db.collection(MARKER).updateOne({}, { $set: { seededAt: new Date() } }, { upsert: true });
  await clearDemo(db);

  const [student, teacher] = await User.create(
    Object.entries(DEMO_USERS).map(([role, user]) => ({
      _id: demoId(role),
      ...user,
      role,
      password,
      isVerified: true,
    })),
  );
  const course = await Course.create({
    _id: demoId("course"),
    ...DEMO_COURSE,
    createdBy: teacher._id,
  });
  await Enrollment.create({ student: student._id, course: course._id });

  await TopicTaxonomy.create(
    DEMO_TOPICS.map(({ topicId, topicName }) => ({
      course: course._id,
      unitId: "data-structures",
      unitName: "Data Structures",
      topicId,
      topicName,
      slug: topicId,
    })),
  );

  for (const note of notes) {
    await Material.create({
      _id: demoId(note.topicId),
      title: note.title,
      courseTitle: course.courseTitle,
      courseNo: course.courseNo,
      type: "Lecture Notes",
      fileUrl: await saveFile(note.tempPath),
      originalFileName: `${note.topicId}.pdf`,
      textContent: note.document.pages.join("\n").trim(),
      topicTags: [{ topicId: note.topicId, confidence: 1, source: "seed", taggedBy: teacher._id }],
      uploadedBy: teacher._id,
    });
  }
  await MaterialChunk.insertMany(
    chunks.map(({ topicId, ...chunk }) => ({ materialId: demoId(topicId), ...chunk })),
  );

  const completedQuiz = buildQuiz(COMPLETED_QUIZ, course._id, teacher._id);
  await Quiz.create([completedQuiz, buildQuiz(OPEN_QUIZ, course._id, teacher._id)]);
  await recordAttempt(completedQuiz, COMPLETED_QUIZ.chosen, student._id);

  await Assignment.create({
    _id: demoId("assignment"),
    course: course._id,
    createdBy: teacher._id,
    title: "Compare two sorting algorithms",
    description: "Explain when you would choose merge sort over quick sort. One page is enough.",
    dueDate: daysFromNow(7),
    totalMarks: 10,
    isPublished: true,
  });
  await Announcement.create({
    _id: demoId("announcement"),
    course: course._id,
    author: teacher._id,
    title: "Welcome to the demo course",
    content: "The lecture notes are under Materials. Quiz 2 on hash tables is open.",
    isPinned: true,
  });
  await Event.create({
    _id: demoId("event"),
    title: "Demo Project Show",
    type: "project_show",
    courses: [{ course: course._id, teacher: teacher._id }],
    eventDate: daysFromNow(14),
    venue: "Room 101",
    description: "Sample event with one registered student.",
    registrationCode: "DEMOSHOW",
    createdBy: teacher._id,
  });
  await EventRegistration.create({ event: demoId("event"), student: student._id });

  return { materials: notes.length, chunks: chunks.length, searchProblem };
};
