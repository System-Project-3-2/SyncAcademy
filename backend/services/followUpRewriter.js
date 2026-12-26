// SPDX-License-Identifier: MIT
/**
 * Turns "What are its advantages?" into a question that can be searched on its own.
 * The model is only called when the message really depends on earlier ones.
 */
import { REWRITE_PROMPT, SYSTEM_PROMPT } from "../config/aiConfig.js";
import { extractKeyTerms } from "./answerRouter.js";
import { streamChat } from "./ollamaService.js";

const MAX_CONTEXT_CHARS = 250;

const REFERS_BACK =
  /\b(?:it|its|they|them|their|he|him|his|she|her|the (?:former|latter|above|previous|same))\b/i;
const POINTS_BACK = /\b(?:this|that|these|those)\b/i;
const CONTINUES =
  /^(?:and|but|so|then|also|what about|how about|why(?: not)?\W*$|how so|tell me more|more|explain (?:more|again|further)|elaborate|continue|go on|give (?:me )?(?:an?|another|some|more) |another|summari[sz]e\W*$|translate|rephrase|simplify|shorter|(?:any |some |an? )?(?:examples?|advantages|disadvantages|benefits|drawbacks|limitations|types|uses|applications)\W*$)/i;

export const dependsOnHistory = (message, history) => {
  if (!history.some((m) => m.role === "user")) return false;
  if (CONTINUES.test(message.trim()) || REFERS_BACK.test(message)) return true;
  // "that" is often just grammar in a long, complete question.
  return POINTS_BACK.test(message) && extractKeyTerms(message).length <= 2;
};

export const rewriteFollowUp = async (message, history, signal) => {
  const previousQuestion = [...history].reverse().find((m) => m.role === "user")?.content || "";
  const fallback = `${previousQuestion.slice(0, MAX_CONTEXT_CHARS)} ${message}`.trim();

  const conversation = history
    .slice(-2)
    .map(
      (m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content.slice(0, MAX_CONTEXT_CHARS)}`,
    )
    .join("\n");

  try {
    const reply = await streamChat(
      [
        // The same system prompt as for answers, so Ollama can reuse its processed prefix.
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `${conversation}\n\nLast message: ${message}\n\n${REWRITE_PROMPT}`,
        },
      ],
      { maxTokens: 50, temperature: 0, signal },
    );
    const question = reply
      .trim()
      .split("\n")[0]
      .replace(/^["']|["']$/g, "")
      .trim();
    return question.length >= 5 && question.length <= 300 ? question : fallback;
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn("[Chat] Follow-up rewrite failed, using previous question:", error.message);
    return fallback;
  }
};
