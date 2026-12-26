// SPDX-License-Identifier: MIT
/**
 * Checks the chatbot's routing against sample questions and the real materials.
 * Read-only, and never calls the chat model, so it finishes in seconds.
 *
 *   npm run chat:tune
 *   RAG_PARTIAL_SCORE=0.6 npm run chat:tune     (try another threshold)
 *
 * After adding new subjects, edit SAMPLES to match your materials and re-run.
 */
import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { aiSettings } from "../config/aiConfig.js";
import { chooseRoute } from "../services/answerRouter.js";
import { findChunks } from "../services/ragService.js";
import { analyzeQuery } from "../services/queryAnalyzer.js";

const SAMPLES = {
  strong: [
    "What is HTTP?",
    "Explain breadth-first search",
    "What is the role of the lexical analyzer?",
    "How does Mobile IP work?",
    "What is the Singleton design pattern?",
    "How does TCP flow control work?",
    "What is a context-free grammar?",
    "What is a fuzzy inference system?",
    "What does DNS do?",
    "Explain the minimax algorithm",
    "What are the layers of the OSI model?",
    "What is COCOMO cost estimation?",
    // Not used when the thresholds were chosen:
    "What is depth-first search?",
    "Explain the proxy design pattern",
    "What is a regular expression in lexical analysis?",
    "What are cookies in HTTP?",
    "what is alpha beta pruning",
    "What is a syntax directed definition?",
  ],
  partial: [
    "How is the Singleton pattern implemented in Rust?",
    "Compare Mobile IP with 5G handover",
    "How do LLVM compilers do type checking?",
    "How is DNS used in Kubernetes?",
    "How does AlphaZero improve on minimax?",
    // Not used when the thresholds were chosen:
    "How does Python's asyncio relate to HTTP requests?",
    "How is breadth-first search used in Facebook friend suggestions?",
    "How does Yacc compare with ANTLR for parsing?",
  ],
  none: [
    "What is photosynthesis?",
    "Explain quicksort",
    "What is the capital of France?",
    "What is an operating system process?",
    "Explain Newton's second law",
    "How do vaccines work?",
    "What is backpropagation?",
    "What is normalization in databases?",
    // Not used when the thresholds were chosen:
    "What is inflation in economics?",
    "How does a transformer neural network work?",
    "What is the Pythagorean theorem?",
    "Explain supply and demand",
    "What is a deadlock?",
    "How do plate tectonics cause earthquakes?",
  ],
};

const settings = aiSettings();
await connectDB();
console.log("Settings:", JSON.stringify(settings.tutor));

let correct = 0;
let total = 0;
for (const [expected, questions] of Object.entries(SAMPLES)) {
  console.log(`\nExpected: ${expected}`);
  for (const question of questions) {
    const { chunks, bestScore } = await findChunks(
      analyzeQuery(question).expandedQueries,
      {},
      settings,
    );
    const { match, coverage } = chooseRoute({ question, chunks, bestScore });
    total += 1;
    if (match === expected) correct += 1;
    console.log(
      `${match === expected ? "  ok  " : "  MISS"} ${match.padEnd(7)} score=${bestScore?.toFixed(3) ?? "none"} ` +
        `terms=${coverage.toFixed(2)}  ${question}`,
    );
  }
}
console.log(`\n${correct}/${total} routed as expected`);
await mongoose.disconnect();
