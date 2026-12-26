// SPDX-License-Identifier: MIT
import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ["user", "assistant"],
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  sources: [
    {
      kind: { type: String, enum: ["material", "web"], default: "material" },
      title: String,
      url: String, // web sources only
      courseTitle: String,
      courseNo: String,
      type: { type: String },
      fileUrl: String,
      page: Number, // first page or slide, if known
      pageEnd: Number,
      pageType: String, // "page" | "slide"
      relevance: Number,
    },
  ],
  // How the answer was produced — stored per assistant message
  ragMetadata: {
    route: String, // 'materials' | 'materials+general' | 'materials+web' | 'web' | 'general' | 'not-covered'
    match: String, // 'strong' | 'partial' | 'none' — how well the materials cover the question
    queryType: String, // 'factual' | 'conceptual' | 'procedural' | 'comparative' | ...
    complexity: String, // 'simple' | 'moderate' | 'complex'
    bestScore: Number, // top cosine similarity score from retrieval
    termCoverage: Number, // share of the question's key terms found in the chunks (0–1)
    standaloneQuestion: String, // rewritten question, for follow-ups only
    webSearchFailed: Boolean,
    latencyMs: Object, // time spent in each step
    settings: Object, // models, thresholds and prompt version that produced the answer
    // Optional self-evaluation scores (RAG_ENABLE_SELF_EVAL=true)
    confidence: Number,
    faithfulness: Number,
    coverage: Number,
    supported: String, // 'YES' | 'PARTIAL' | 'NO'
    parseFailed: Boolean,
    passed: Boolean, // would have been accepted by the self-evaluation
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

const chatSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      default: "New Chat",
    },
    messages: [messageSchema],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

// Auto-generate title from first user message
chatSessionSchema.pre("save", async function () {
  if (this.isNew && this.messages.length > 0) {
    const firstMsg = this.messages.find((m) => m.role === "user");
    if (firstMsg && this.title === "New Chat") {
      this.title = firstMsg.content.substring(0, 60) + (firstMsg.content.length > 60 ? "..." : "");
    }
  }
});

const ChatSession = mongoose.model("ChatSession", chatSessionSchema);

export default ChatSession;
