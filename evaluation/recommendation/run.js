// SPDX-License-Identifier: MIT
/**
 * Makes every table and figure of the recommendation evaluation again, from fixed seeds.
 * Needs neither a database nor an AI model.
 */
import fs from "node:fs";
import os from "node:os";
import { Worker } from "node:worker_threads";
import { inEvaluation, writeFile } from "../lib/files.js";
import { saveTable } from "../lib/tables.js";
import { drawLineChart } from "./chart.js";
import { SEEDS } from "./conditions.js";
import { makeFigures, makeTables } from "./report.js";

const FOLDER = "recommendation/results";
const workerCount = Math.max(1, Math.min(4, os.availableParallelism() - 1));

/** The order of the seeds is kept, whichever finishes first. */
const scoreAll = async () => {
  const scores = [];
  let next = 0;
  const work = () =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./worker.js", import.meta.url));
      let index;
      const giveNext = () => {
        if (next === SEEDS.length) return resolve(worker.terminate());
        index = next++;
        return worker.postMessage(SEEDS[index]);
      };
      worker.on("error", reject);
      worker.on("message", (result) => {
        scores[index] = result;
        giveNext();
      });
      giveNext();
    });
  await Promise.all(Array.from({ length: workerCount }, work));
  return scores;
};

const scores = await scoreAll();
const tables = makeTables(scores);
const figures = makeFigures(scores);

// Only the files: Windows can't remove a folder that is open somewhere
if (fs.existsSync(inEvaluation(FOLDER)))
  fs.readdirSync(inEvaluation(FOLDER)).forEach((file) => fs.rmSync(inEvaluation(FOLDER, file)));
tables.forEach((table) => saveTable({ ...table, script: "recommendation/run.js" }, FOLDER));
figures.forEach((figure) => writeFile(`${FOLDER}/${figure.name}.svg`, drawLineChart(figure)));
console.log(`Written to evaluation/${FOLDER}: ${tables.length} tables, ${figures.length} figures`);
