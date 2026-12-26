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

| Method                        | Recommends                                                                                                                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Random                        | Any material                                                                                                                                                                                             |
| Most recent                   | The newest materials                                                                                                                                                                                     |
| Most popular                  | The most opened materials. **The openings are made up:** each student opens 5 materials, at least 3 of them on their truly weakest topic. That favours this method                                       |
| Tags only                     | Materials on the topics with the most results, without looking at the scores                                                                                                                             |
| Plain average                 | As SyncAcademy, but with the plain average of a student's results as mastery                                                                                                                             |
| **SyncAcademy**               | What the application shows: materials on topics with mastery below 0.5 first, then on the other lowest topics. With fewer than 4 results only the first kind, and the newest materials if there are none |
| SyncAcademy, weak topics only | The application's earlier rule: only topics below 0.5, or the newest materials                                                                                                                           |

The rule for choosing topics was decided with other seeds than those reported here.

## Results

Main condition, from [`results/recommendation.csv`](results/recommendation.csv), which also has the intervals:

| Method                        | MRR   | P@3   | nDCG@5 | Weakest topic first |
| ----------------------------- | ----- | ----- | ------ | ------------------- |
| Random                        | 0.540 | 0.329 | 0.271  | 0.162               |
| Most recent                   | 0.544 | 0.332 | 0.273  | 0.177               |
| Most popular                  | 0.585 | 0.389 | 0.347  | 0.245               |
| Tags only                     | 0.418 | 0.308 | 0.255  | 0.150               |
| Plain average                 | 0.723 | 0.663 | 0.550  | 0.412               |
| **SyncAcademy**               | 0.715 | 0.661 | 0.547  | 0.414               |
| SyncAcademy, weak topics only | 0.683 | 0.616 | 0.485  | 0.380               |

![nDCG@5 by number of results](results/recommendation-results.svg)

**Where SyncAcademy wins:** it is clearly better than random, recent, popular and tags only, and than its earlier rule (p < 0.001 for every metric). With 150 results the earlier rule reached an nDCG@5 of 0.549, and the present one 0.717.

**Where it does not win:**

- **It is not better than the plain average.** The two are about the same, and the plain average is slightly ahead in MRR (0.008, p = 0.004), and in nDCG@5 with 150 results (0.008, p = 0.005).
- **New students:** without results it is no better than random. With up to 3 results, the most popular materials are better.
- **Preferring new results** helps only when a student's strengths change (nDCG@5 0.485 with half-life 10, 0.463 without). When they stay the same, it makes no difference. The change that was tested is extreme: all strengths are drawn again halfway.
- **Wrong tags hurt.** With half of the materials tagged wrongly, nDCG@5 falls from 0.547 to 0.378.
- These measures look only at the order of the topics, not at whether a student needs help at all.

[`results/recommendation-not-best.csv`](results/recommendation-not-best.csv) lists every condition where another method has a higher nDCG@5.

## Files

| File                                | Does                                                                |
| ----------------------------------- | ------------------------------------------------------------------- |
| `conditions.js`                     | Seeds and everything that is varied                                 |
| `cases.js`                          | Turns generated data into what the application knows, and the truth |
| `methods.js`                        | The compared methods. Add a recommender here                        |
| `score.js`, `report.js`, `chart.js` | Metrics, tables and figures                                         |

If the generator, the mastery score or the ranking changes, run the command again and commit `results/`. CI fails when they no longer match.
