// SPDX-License-Identifier: MIT
/** Scores the search strategies against the agreed relevance grades. */
import { ndcgAt, precisionAt, recallAt, reciprocalRank } from "./metrics.js";
import { tuningGrid } from "./search.js";
import { mean } from "./statistics.js";

export const METRICS = {
  "P@5": (ranking, grades) => precisionAt(5, ranking, grades),
  "Recall@10": (ranking, grades) => recallAt(10, ranking, grades),
  "nDCG@10": (ranking, grades) => ndcgAt(10, ranking, grades),
  MRR: reciprocalRank,
};

/**
 * Sort the questions by what the annotators found, not by what the author expected.
 * An answerable question without a relevant passage, or an off-topic one with an answer
 * in the book, is left out and counted.
 */
export const splitQuestions = (questions, gradesOf) => {
  const groups = { answerable: [], offTopic: [], excluded: [] };
  for (const question of questions) {
    const best = Math.max(0, ...gradesOf.get(question.id).values());
    if (question.kind === "answerable")
      (best >= 1 ? groups.answerable : groups.excluded).push(question);
    else (best < 2 ? groups.offTopic : groups.excluded).push(question);
  }
  return groups;
};

/** Scores of one set-up: per question for each metric, and for off-topic questions. */
export const scoreSetup = async (search, strategy, choice, groups, gradesOf) => {
  const scores = Object.fromEntries(Object.keys(METRICS).map((name) => [name, []]));
  let unjudged = 0;
  for (const { id, text } of groups.answerable) {
    const ranking = await search(text, strategy, choice);
    const grades = gradesOf.get(id);
    unjudged += ranking.filter((passage) => !grades.has(passage)).length;
    for (const [name, metric] of Object.entries(METRICS))
      scores[name].push(metric(ranking, grades));
  }
  const answeredOffTopic = [];
  for (const { text } of groups.offTopic)
    answeredOffTopic.push(Number((await search(text, strategy, choice)).length > 0));
  return { scores, answeredOffTopic, unjudged };
};

/**
 * The settings with the best mean over the development questions of nDCG@10, where an
 * off-topic question scores 1 when nothing is shown and 0 otherwise. The application's
 * defaults win a tie.
 */
export const tune = async (search, strategy, groups, gradesOf) => {
  let best = { objective: -1 };
  for (const choice of tuningGrid(strategy)) {
    const { scores, answeredOffTopic } = await scoreSetup(
      search,
      strategy,
      choice,
      groups,
      gradesOf,
    );
    const objective = mean([...scores["nDCG@10"], ...answeredOffTopic.map((shown) => 1 - shown)]);
    if (objective > best.objective + 1e-12) best = { choice, objective };
  }
  return best;
};
