// SPDX-License-Identifier: MIT
/**
 * Learning Event Controller
 * Records what a student's browser reports, such as opening a material
 */
import mongoose from "mongoose";
import Course from "../models/courseModel.js";
import LearningEvent from "../models/learningEventModel.js";
import Material from "../models/materialModel.js";
import { canAccessCourse } from "../utils/courseAccess.js";
import { clamp01 } from "../utils/ktMasteryEngine.js";

// What a student's browser may report. Quiz and assignment results are
// recorded by the server alone, so a student can't invent their own scores.
const CLIENT_EVENT_SOURCES = {
  material_view: "material",
  material_download: "material",
  hint_used: "hint",
};
const MAX_EVENTS_PER_REQUEST = 100;
const MAX_TIME_SPENT_SEC = 24 * 60 * 60;

const shortText = (value, max = 120) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const validateClientEvent = (body) => {
  if (!body || typeof body !== "object") return "Each event must be an object";
  if (!mongoose.isValidObjectId(body.courseId)) return "A valid courseId is required";
  if (!shortText(body.topicId)) return "Missing required field: topicId";
  if (!Object.hasOwn(CLIENT_EVENT_SOURCES, String(body.eventType))) {
    return `eventType must be one of ${Object.keys(CLIENT_EVENT_SOURCES).join(", ")}`;
  }
  if (body.materialId && !mongoose.isValidObjectId(body.materialId)) {
    return "materialId must be a valid ID";
  }
  const timeSpent = Number(body.timeSpentSec ?? 0);
  if (!(timeSpent >= 0 && timeSpent <= MAX_TIME_SPENT_SEC)) return "timeSpentSec is out of range";
  return null;
};

const toClientEventDoc = (body, studentId) => ({
  student: studentId,
  course: body.courseId,
  topicId: shortText(body.topicId),
  subtopicId: shortText(body.subtopicId),
  sourceType: CLIENT_EVENT_SOURCES[body.eventType],
  eventType: body.eventType,
  timeSpentSec: Number(body.timeSpentSec ?? 0),
  hintUsed: body.eventType === "hint_used",
  materialId: body.materialId || null,
  materialType: shortText(body.materialType),
  materialTopicMatchScore: clamp01(Number(body.materialTopicMatchScore) || 0),
  metadata: {
    recommendationAction: shortText(body.metadata?.recommendationAction),
    reasonCodes: (Array.isArray(body.metadata?.reasonCodes) ? body.metadata.reasonCodes : [])
      .slice(0, 10)
      .map((code) => shortText(code)),
  },
});

/** Split events into documents to save and reasons for the ones refused. */
const checkClientEvents = async (events, user) => {
  const accepted = [];
  const rejected = [];
  const accessByCourse = new Map();

  for (const [index, event] of events.entries()) {
    const message = validateClientEvent(event);
    if (message) {
      rejected.push({ index, status: 400, message });
      continue;
    }

    const courseId = String(event.courseId);
    if (!accessByCourse.has(courseId)) {
      accessByCourse.set(courseId, await canAccessCourse(user._id, courseId, user.role));
    }
    if (!accessByCourse.get(courseId)) {
      rejected.push({ index, status: 403, message: "You do not have access to this course" });
      continue;
    }

    if (event.materialId) {
      const course = await Course.findById(courseId).select("courseNo").lean();
      const isInCourse = await Material.exists({
        _id: String(event.materialId),
        courseNo: course?.courseNo,
      });
      if (!isInCourse) {
        rejected.push({ index, status: 400, message: "That material is not part of this course" });
        continue;
      }
    }
    accepted.push(toClientEventDoc(event, user._id));
  }

  return { accepted, rejected };
};

export const logLearningEvent = async (req, res) => {
  try {
    const { accepted, rejected } = await checkClientEvents([req.body], req.user);
    if (rejected.length) {
      return res.status(rejected[0].status).json({ message: rejected[0].message });
    }

    res.status(201).json(await LearningEvent.create(accepted[0]));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const logLearningEventsBulk = async (req, res) => {
  try {
    const events = Array.isArray(req.body?.events) ? req.body.events : [];
    if (!events.length) {
      return res.status(400).json({ message: "events array is required" });
    }
    if (events.length > MAX_EVENTS_PER_REQUEST) {
      return res
        .status(400)
        .json({ message: `Send at most ${MAX_EVENTS_PER_REQUEST} events at a time` });
    }

    const { accepted, rejected } = await checkClientEvents(events, req.user);
    const inserted = accepted.length ? await LearningEvent.insertMany(accepted) : [];

    res.status(201).json({
      insertedCount: inserted.length,
      rejectedCount: rejected.length,
      rejected: rejected.map(({ index, message }) => ({ index, message })),
      insertedIds: inserted.map((e) => e._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
