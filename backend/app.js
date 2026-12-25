// SPDX-License-Identifier: MIT
import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import multer from "multer";
import {
  corsOptions,
  hideServerErrors,
  rejectQueryOperators,
  removeUnusedUploads,
} from "./middleware/securityMiddleware.js";
import { signFileFields } from "./utils/fileStorage.js";

import authRoutes from "./routes/authRoutes.js";
import materialRoutes from "./routes/materialRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import statsRoutes from "./routes/statsRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import enrollmentRoutes from "./routes/enrollmentRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import discussionRoutes from "./routes/discussionRoutes.js";
import assignmentRoutes from "./routes/assignmentRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import courseInvitationRoutes from "./routes/courseInvitationRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import topicTagRoutes from "./routes/topicTagRoutes.js";
import knowledgeTracingRoutes from "./routes/knowledgeTracingRoutes.js";
import fileRoutes from "./routes/fileRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";

const app = express();

// Every response turns stored file addresses into links the user can open
app.set("json replacer", signFileFields);

// Behind a hosting proxy, the visitor's real address is needed for rate limits
app.set(
  "trust proxy",
  Number(process.env.TRUST_PROXY_HOPS ?? (process.env.NODE_ENV === "production" ? 1 : 0)),
);

app.use(helmet());
app.use(cors(corsOptions));
app.use(hideServerErrors);

const bodyLimit = process.env.JSON_BODY_LIMIT || "1mb";
app.use(express.json({ limit: bodyLimit }));
app.use(express.urlencoded({ extended: true, limit: bodyLimit }));
app.use(rejectQueryOperators);
app.use(removeUnusedUploads);

app.get("/", (req, res) => {
  res.send("Welcome to the Educational Materials API");
});

// For containers and monitoring: is the server able to answer requests?
app.get("/api/health", (req, res) => {
  const isDatabaseReady = mongoose.connection.readyState === 1;
  res
    .status(isDatabaseReady ? 200 : 503)
    .json({ status: isDatabaseReady ? "ok" : "unavailable", database: isDatabaseReady });
});

app.use("/api/auth", authRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/feedbacks", feedbackRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/users", userRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/courses", courseRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/discussions", discussionRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/course-invitations", courseInvitationRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/topic-tags", topicTagRoutes);
app.use("/api/kt", knowledgeTracingRoutes);
app.use("/api/files", fileRoutes);
app.use("/", recommendationRoutes);

// Uploads, request bodies and anything a route didn't handle itself
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "File too large. Maximum size is 50MB." });
  }
  if (err instanceof multer.MulterError || /^Only .+ allowed$/.test(err.message)) {
    return res.status(400).json({ message: err.message });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request is too large" });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ message: "Invalid request" });
  }

  res.status(500).json({ message: err.message });
});

export default app;
