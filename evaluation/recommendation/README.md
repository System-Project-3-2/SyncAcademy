# Recommendation evaluation

Do the recommendations find what a student is weak at? Simulated students are used, because their true strengths are known.

```bash
npm --prefix backend ci
npm --prefix evaluation run recommendation
```

This takes about a minute and writes every table (CSV and LaTeX) and figure (SVG) to `results/`. It needs no database, AI model or internet. The seeds are fixed, so the files always come out the same.

> **What this can't show.** The students are simulated with the assumptions in [`docs/ANALYTICS.md`](../../docs/ANALYTICS.md). The results show whether the method finds known weaknesses. They do not show that real students learn more.

## Set-up

- **Students:** 30 seeds with 100 students each. A student takes one of four courses with 6 topics and has 35 quiz answers and assignments. Each topic has 3 materials.
- **Truth:** the simulated skill on each topic after the last result. Only the scoring sees it.
- **Relevant materials:** those on the student's two truly weakest topics. nDCG@5 counts the weakest topic more.
- **Statistics:** the students of one seed are averaged, so there are 30 samples. Intervals are 95% bootstrap intervals over seeds. The methods are compared with a paired randomisation test and Holm's correction.
- **The application's own code** calculates the mastery scores and ranks the materials. Each method gives up to 5 materials, as in the application.

| Method                 | Recommends                                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Random                 | Any material                                                                                                                                                       |
| Most recent            | The newest materials                                                                                                                                               |
| Most popular           | The most opened materials. **The openings are made up:** each student opens 5 materials, at least 3 of them on their truly weakest topic. That favours this method |
| Tags only              | Materials on the topics with the most results, without looking at the scores                                                                                       |
| Plain average          | As SyncAcademy, but with the plain average of a student's results as mastery                                                                                       |
| **SyncAcademy**        | What the application shows: materials on topics with mastery below 0.5, or the newest ones if there are none                                                       |
| ..., no weakness limit | The same two methods, for the lowest topics even if they are above 0.5                                                                                             |

## Results

Main condition, from [`results/recommendation.csv`](results/recommendation.csv), which also has the intervals:

| Method                           | MRR   | P@3   | nDCG@5 | Weakest topic first |
| -------------------------------- | ----- | ----- | ------ | ------------------- |
| Random                           | 0.540 | 0.329 | 0.271  | 0.164               |
| Most recent                      | 0.544 | 0.331 | 0.276  | 0.166               |
| Most popular                     | 0.591 | 0.391 | 0.347  | 0.258               |
| Tags only                        | 0.426 | 0.316 | 0.257  | 0.150               |
| Plain average                    | 0.699 | 0.624 | 0.496  | 0.394               |
| **SyncAcademy**                  | 0.699 | 0.633 | 0.502  | 0.397               |
| Plain average, no weakness limit | 0.733 | 0.676 | 0.563  | 0.434               |
| SyncAcademy, no weakness limit   | 0.727 | 0.673 | 0.560  | 0.431               |

![nDCG@5 by number of results](results/recommendation-results.svg)

**Where SyncAcademy wins:** it is clearly better than random, recent, popular and tags only (p < 0.001 for every metric).

**Where it does not win:**

- **It is about as good as the plain average.** In the main condition the largest difference is 0.009, in P@3.
- **The limit of 0.5 costs quality.** Without it, nDCG@5 rises from 0.502 to 0.560, and with 150 results from 0.556 to 0.726. With the limit, a student who is above 0.5 everywhere gets the newest materials instead of help with the lowest topics. This measure looks only at the order of the topics, not at whether a student needs help at all.
- **New students:** without results it is no better than random. With up to 3 results, the most popular materials are better.
- **Preferring new results** helps only when a student's strengths change (nDCG@5 0.426 with half-life 10, 0.394 without). When they stay the same, it makes no difference. The change that was tested is extreme: all strengths are drawn again halfway.
- **Wrong tags hurt.** With half of the materials tagged wrongly, nDCG@5 falls from 0.502 to 0.339, and the most popular materials (0.348) are as good.

[`results/recommendation-not-best.csv`](results/recommendation-not-best.csv) lists every condition where another method has a higher nDCG@5.

## Files

| File                                | Does                                                                |
| ----------------------------------- | ------------------------------------------------------------------- |
| `conditions.js`                     | Seeds and everything that is varied                                 |
| `cases.js`                          | Turns generated data into what the application knows, and the truth |
| `methods.js`                        | The compared methods. Add a recommender here                        |
| `score.js`, `report.js`, `chart.js` | Metrics, tables and figures                                         |

If the generator, the mastery score or the ranking changes, run the command again and commit `results/`. CI fails when they no longer match.
