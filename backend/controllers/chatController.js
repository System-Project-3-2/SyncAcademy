/**
 * Chat Controller
 * Handles the AI Tutor endpoints
 */
import mongoose from "mongoose";
import ChatSession from "../models/chatSessionModel.js";
import { answerQuestion, warmUp } from "../services/ragService.js";
import { checkOllamaHealth, ModelError } from "../services/ollamaService.js";

const MAX_MESSAGE_CHARS = 2000;
const HISTORY_MESSAGES = 4; // two exchanges: enough for follow-ups, short enough to stay fast

/** Validate the request and load its chat session. Sends the error response and returns null if invalid. */
const readChatRequest = async (req, res) => {
  const { message, sessionId, filters } = req.body;
  const question = typeof message === "string" ? message.trim() : "";

  if (!question) {
    res.status(400).json({ message: "Message is required" });
    return null;
  }
  if (question.length > MAX_MESSAGE_CHARS) {
    res.status(400).json({ message: `Message is too long. The limit is ${MAX_MESSAGE_CHARS} characters.` });
    return null;
  }

  const session = !sessionId
    ? new ChatSession({ user: req.user._id, messages: [] })
    : mongoose.isValidObjectId(sessionId) &&
      (await ChatSession.findOne({ _id: sessionId, user: req.user._id }));
  if (!session) {
    res.status(404).json({ message: "Chat session not found" });
    return null;
  }
  return { question, session, filters };
};

/** Answer the question, save both messages and return the reply for the client. */
const answerAndSave = async ({ question, session, filters }, options = {}) => {
  const history = session.messages
    .slice(-HISTORY_MESSAGES)
    .map(({ role, content }) => ({ role, content }));

  const { answer, sources, metadata } = await answerQuestion({ question, history, filters, ...options });

  // The session title is set from the first message by the model's save hook.
  session.messages.push({ role: "user", content: question });
  session.messages.push({ role: "assistant", content: answer, sources, ragMetadata: metadata });
  await session.save();

  const reply = session.messages[session.messages.length - 1];
  return {
    sessionId: session._id,
    message: {
      role: "assistant",
      content: reply.content,
      sources: reply.sources,
      ragMetadata: reply.ragMetadata,
      timestamp: reply.timestamp,
    },
  };
};

const describeError = (error) => {
  console.error("Chat error:", error.message, error.cause?.message || "");
  return error instanceof ModelError
    ? { status: error.status, message: error.message }
    : { status: 500, message: "Something went wrong while answering. Please try again." };
};

/**
 * POST /api/chat
 * Send a message and get the whole answer at once
 */
export const sendMessage = async (req, res) => {
  try {
    const request = await readChatRequest(req, res);
    if (request) res.json(await answerAndSave(request));
  } catch (error) {
    const { status, message } = describeError(error);
    res.status(status).json({ message });
  }
};

/**
 * POST /api/chat/stream
 * Send a message and get the answer as it is written: one JSON event per line.
 *   route  { route }               where the answer comes from
 *   token  { text }                next piece of the answer
 *   reset  {}                      discard the text so far; a better answer follows
 *   done   { sessionId, message }  final saved answer
 *   error  { message }
 */
export const streamMessage = async (req, res) => {
  const disconnected = new AbortController();
  res.on("close", () => disconnected.abort());

  try {
    const request = await readChatRequest(req, res);
    if (!request) return;

    res.set({
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    const send = (event) => res.write(`${JSON.stringify(event)}\n`);

    const reply = await answerAndSave(request, { onEvent: send, signal: disconnected.signal });
    send({ type: "done", ...reply });
  } catch (error) {
    if (disconnected.signal.aborted) return; // the user closed the page
    const { status, message } = describeError(error);
    if (!res.headersSent) return res.status(status).json({ message });
    res.write(`${JSON.stringify({ type: "error", message })}\n`);
  }
  res.end();
};

/**
 * POST /api/chat/warm-up
 * Prepare the AI model while the user is still typing the first question
 */
export const warmUpModel = (req, res) => {
  res.status(202).json({ message: "Warming up" });
  warmUp();
};

/**
 * GET /api/chat/sessions
 * Get all chat sessions for the current user
 */
export const getSessions = async (req, res) => {
  try {
    const sessions = await ChatSession.find({ user: req.user._id })
      .select("title createdAt updatedAt messages")
      .sort({ updatedAt: -1 })
      .lean();

    // Add message count and last message preview
    const formatted = sessions.map((s) => ({
      _id: s._id,
      title: s.title,
      messageCount: s.messages.length,
      lastMessage:
        s.messages.length > 0
          ? s.messages[s.messages.length - 1].content.substring(0, 80)
          : "",
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * GET /api/chat/sessions/:id
 * Get a specific chat session with all messages
 */
export const getSession = async (req, res) => {
  try {
    const session = await ChatSession.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!session) {
      return res.status(404).json({ message: "Chat session not found" });
    }

    res.json(session);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * DELETE /api/chat/sessions/:id
 * Delete a chat session
 */
export const deleteSession = async (req, res) => {
  try {
    const session = await ChatSession.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!session) {
      return res.status(404).json({ message: "Chat session not found" });
    }

    res.json({ message: "Chat session deleted" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * DELETE /api/chat/sessions
 * Delete all chat sessions for the current user
 */
export const clearSessions = async (req, res) => {
  try {
    await ChatSession.deleteMany({ user: req.user._id });
    res.json({ message: "All chat sessions cleared" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * GET /api/chat/health
 * Check if the AI model (Ollama) is available
 */
export const healthCheck = async (req, res) => {
  try {
    const health = await checkOllamaHealth();
    res.json(health);
  } catch (error) {
    res.status(500).json({ healthy: false, error: error.message });
  }
};
