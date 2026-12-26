// SPDX-License-Identifier: MIT
/** Write what has to be labelled for labelling/index.html. Tutor and quiz need their outputs. */
import { loadPassages } from "../lib/corpus.js";
import { loadQuestions, readJsonLines, writeFile } from "../lib/files.js";
import { FIELDS } from "../lib/labels.js";
import { quizTasks, searchTasks, tutorTasks } from "../lib/tasks.js";

const passages = await loadPassages();
const questions = loadQuestions();
const tasks = {
  search: await searchTasks(passages, questions),
  tutor: await tutorTasks(passages, questions, readJsonLines("outputs/tutor.jsonl")),
  quiz: quizTasks(passages, readJsonLines("outputs/quiz.jsonl")),
};

for (const [kind, groups] of Object.entries(tasks)) {
  const text = JSON.stringify({ fields: FIELDS[kind], groups });
  writeFile(`labelling/tasks/${kind}.js`, `(window.TASKS ??= {}).${kind} = ${text};\n`);
  const items = groups.reduce((sum, group) => sum + group.items.length, 0);
  console.log(`${kind}: ${items} items in ${groups.length} groups`);
}
