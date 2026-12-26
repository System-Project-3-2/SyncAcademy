// SPDX-License-Identifier: MIT
/** Scores the seeds that run.js sends, one after another. */
import { parentPort } from "node:worker_threads";
import { CONDITIONS, STUDENTS } from "./conditions.js";
import { scoreSeed } from "./score.js";

parentPort.on("message", (seed) => {
  parentPort.postMessage(
    Object.fromEntries(
      Object.entries(CONDITIONS).map(([name, condition]) => [
        name,
        scoreSeed(seed, STUDENTS, condition),
      ]),
    ),
  );
});
