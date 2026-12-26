// SPDX-License-Identifier: MIT
/** What is varied. Everything else stays as in the main condition. */
/** Not the seeds with which the rule for choosing topics was decided. */
export const SEEDS = Array.from({ length: 30 }, (_, i) => `test-${i + 1}`);
export const STUDENTS = 100;

export const MAIN = "main";
export const RESULT_COUNTS = [0, 1, 2, 3, 4, 5, 10, 20, 35, 70, 150];
export const TOPIC_COUNTS = [3, 6, 9, 12];
export const TAG_SHARES = [0, 0.1, 0.25, 0.5];
export const TAG_PROBLEMS = [
  { on: "materialTags", problem: "missing", label: "Materials without a tag" },
  { on: "materialTags", problem: "wrong", label: "Materials with a wrong tag" },
  { on: "questionTags", problem: "missing", label: "Questions without a tag" },
  { on: "questionTags", problem: "wrong", label: "Questions with a wrong tag" },
];
export const HALF_LIVES = [1, 3, 10, 30, Infinity];
/** More results than in the main condition, because recency needs a history. */
export const RECENCY_RESULTS = 70;
export const RECENCY_CASES = [
  { change: false, label: "Strengths stay the same" },
  { change: true, label: "Strengths change halfway" },
];

export const resultsKey = (count) => `Results per student: ${count}`;
export const topicsKey = (count) => `Topics per course: ${count}`;
export const tagsKey = ({ label }, share) => `${label}: ${share * 100}%`;
export const recencyKey = ({ label }, halfLife) =>
  `${label}, half-life ${halfLife === Infinity ? "none" : halfLife}`;

/** These have the settings of the main condition. They are needed in tables and figures. */
export const SAME_AS_MAIN = [
  resultsKey(35),
  topicsKey(6),
  ...TAG_PROBLEMS.map((tag) => tagsKey(tag, 0)),
];

/** Every condition by name, with options for buildCases(). */
export const CONDITIONS = {
  [MAIN]: {},
  ...Object.fromEntries(
    RESULT_COUNTS.map((results) => [resultsKey(results), { options: { results } }]),
  ),
  ...Object.fromEntries(TOPIC_COUNTS.map((topics) => [topicsKey(topics), { options: { topics } }])),
  ...Object.fromEntries(
    TAG_PROBLEMS.flatMap((tag) =>
      TAG_SHARES.map((share) => [
        tagsKey(tag, share),
        { options: { [tag.on]: { [tag.problem]: share } } },
      ]),
    ),
  ),
  ...Object.fromEntries(
    RECENCY_CASES.flatMap((recency) =>
      HALF_LIVES.map((halfLife) => [
        recencyKey(recency, halfLife),
        {
          options: { results: RECENCY_RESULTS, change: recency.change },
          parameters: { halfLife },
        },
      ]),
    ),
  ),
};
