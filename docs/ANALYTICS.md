# Learning analytics and synthetic data

How SyncAcademy estimates what a student knows, recommends materials, tags topics, and makes data for testing all of this. The parameters are in `backend/config/masteryConfig.js` and `backend/synthetic/learner.js`.

## Mastery

A student has one mastery score per topic, from 0 to 1:

```
mastery = (n0 * p0 + sum(w * s)) / (n0 + sum(w))
```

- `s` is the score of one result. A quiz answer is 0 or 1. An assignment is its share of the marks, so 7 of 10 counts as 0.7.
- `w` is the weight of that result: `0.5 ^ (a / h) * min(k, m) / k`, where `a` is the number of newer moments with a result on the topic, and `k` is the number of answers on the topic in the same quiz.

| Parameter | Value | Meaning |
|---|---|---|
| `priorMean` (p0) | 0.5 | Score of a student without results |
| `priorWeight` (n0) | 2 | Number of answers this start counts as |
| `halfLife` (h) | 10 | A result counts half after this many newer quizzes or assignments |
| `maxPerAssessment` (m) | 3 | One quiz counts as at most this many answers |

Examples, all with one question on the topic per quiz:

| Results | Mastery |
|---|---|
| None | 0.50 |
| One right answer | 0.67 |
| Ten right answers | 0.89 |
| Ten wrong answers | 0.11 |

**Confidence** is `sum(w) / (n0 + sum(w))`: the share of the score that comes from results. It is not a probability that the score is right.

The score is always calculated from the results, never from the previous score. Repeating the calculation changes nothing. The values were chosen to meet the project's requirements, not fitted to real students.

The latest 300 results on a topic are used. If `KT_MODEL_SERVICE_URL` is set, an outside model gives the score instead.

## Weak topics and recommendations

A topic is weak if its mastery is below 0.5 and the student has at least one result on it.

Materials are recommended for weak topics. From 4 results in a course, the student's other topics follow, lowest first, so a student without weak topics is helped too. Every endpoint and page uses the same formula:

```
contribution of a topic = (1 - mastery) * confidence of the material's tag
score of a material     = 1 - product(1 - contribution), over the chosen topics it is tagged with
```

- The five lowest topics are used, and at most three materials have the same main topic.
- Only tagged materials can be recommended.
- A material that the student dismissed is left out, and the next best one takes its place. It can be brought back. This is stored as a learning event with `metadata.recommendationAction` `dismiss` or `restore`, and the latest one counts. It doesn't change mastery.
- `/recommendations/:userId/:courseId` offers the newest materials, with score 0, when nothing fits.

Each recommendation lists `topics` with the mastery, tag confidence and contribution that were used. `/api/kt/explainability/:courseId` lists the results behind each mastery score. Their contributions add up to `mastery - 0.5`.

How well this finds what simulated students are weak at, and where it does not, is measured in [`evaluation/recommendation`](../evaluation/recommendation/README.md).

## Topic tags

- **Upload.** If the teacher chooses no topics, those named in the file are suggested (`source: "auto"`). A name counts in singular or plural, and so does an alias. The teacher confirms them under "View tags", or changes them with "Edit".
- **Generated questions** inherit the topics of their source material. If it has several, a question keeps those that it or its source text names, or else the strongest one.
- **No topic found:** nothing is saved, and the teacher sees "Needs a topic". Answers to such a question don't affect mastery.

**By meaning.** If no topic is named, the topic whose name and description are closest in meaning is suggested, but only if its similarity is at least 0.05 higher than that of the second one. `TOPIC_TAG_USE_EMBEDDINGS=false` turns this off.

It is used only where a teacher can see and change the topic: for uploads, generated questions, and questions of a quiz that is published or tagged. When a student's answer or an assignment is recorded, or old questions are repaired, only names count.

`npm run topic-tags:evaluate` compares both on 106 labelled texts. It needs a working embedding provider. With `bge-small-en-v1.5`:

| Sample | By name: right / wrong / none | Name, else meaning: right / wrong / none |
|---|---|---|
| Synthetic questions (72) | 24 / 1 / 47 | 37 / 2 / 33 |
| Synthetic notes (12) | 10 / 1 / 1 | 11 / 1 / 0 |
| Demo questions (17) | 10 / 0 / 7 | 13 / 0 / 4 |
| Demo notes (5) | 5 / 0 / 0 | 5 / 0 / 0 |
| **All (106)** | **49 / 2 / 55** | **66 / 3 / 37** |

- Meaning adds 17 right topics and 1 wrong one. With `all-MiniLM-L6-v2` it adds 37 right and 5 wrong ones. Other models were not measured.
- **The margin of 0.05 was chosen on these same texts,** so expect more mistakes on others. The earlier margin of 0.02, set before measuring, added 29 right and 9 wrong ones. The larger one was preferred because a teacher is asked when there is no topic, but may overlook a wrong one.

The project wrote these texts itself, each for a known topic. They are not a sample of real course materials.

## Synthetic data

The admin page, the command line and tests use the same generator, `backend/synthetic/dataset.js`.

```bash
cd backend
npm run synthetic -- --seed 42                    # save in the database
npm run synthetic -- --seed 42 --out data.json    # write a file, without a database
npm run synthetic -- --cleanup synth-42           # remove it
```

The same seed, sizes and generator version give the same data and the same SHA-256 checksum. Dates are relative to the end of the data, so use `--end-date` for identical dates in the database.

### The students

```
skill on a topic = ability + strength on the topic + what practice added
P(right answer)  = 0.25 + 0.70 * logistic(skill - difficulty)
```

| Part | Value |
|---|---|
| Ability | Normal, mean 0, deviation 0.8 |
| Strength on each topic | Normal, mean 0, deviation 1 |
| Practice | Each answer or assignment adds the student's learning rate, between 0 and 0.06 |
| Difficulty | Easy -0.8, medium 0, hard 0.8 |
| Guess and slip | 0.25 and 0.05 |
| Assignment | `logistic(skill)` plus noise with deviation 0.08 |

**These values are assumptions.** Results on this data show whether the calculation works, not whether it helps real students.

The true strengths are saved in the collection `syntheticlearners`. The application never reads them. Mastery is calculated with the same function as for real students.

### Can the weakest topic be found?

The topic with the lowest mastery is compared with the truly weakest of the six topics. A guess is right 17% of the time. Average of 5 seeds with 200 students each, from `tests/syntheticDataset.test.js`:

| Results per student | Weakest topic found |
|---|---|
| 12 | 34% |
| 35 | 43% |
| 150 | 62% |

### What is made

- Courses with topics, and materials with text on their topic, cut into chunks for search and the tutor. This needs an embedding provider. Without one, everything else is made and a notice explains it.
- Quizzes whose questions can be answered from the materials. A long quiz list repeats questions, because there are six facts per topic.
- Results as learning events, without quiz attempts, so a synthetic student can still take the quizzes.

### Labels

Names of synthetic accounts, courses, materials and quizzes start with "Synthetic", and the accounts use the reserved domain `synthetic.example`. Exports have a `synthetic` column, which is 1 for generated and demo students.

## Export for research

`npm run kt:dataset:export` in `backend/` writes all results as a table, without names, emails or database ids. With `-- --seed 42` it uses generated students and needs no database. [backend/ml/README.md](../backend/ml/README.md) describes the columns, what to check before sharing real data, and the offline models that can be trained on it.

## After updating an older installation

Back up the database, then run in `backend/`:

```bash
npm run topic-tags:repair -- --dry-run   # count only
npm run topic-tags:repair                # topics for old questions; lists those a teacher must tag
npm run kt:recalculate -- --dry-run
npm run kt:recalculate                   # all mastery scores, without answers recorded twice
```

Synthetic datasets made by older versions have unrealistic scores. Remove them on the admin page and make new ones.
