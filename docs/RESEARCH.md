# Research guide

What you can study with SyncAcademy, and how to repeat what we did.

| You want to | Start with |
|---|---|
| Check our numbers | [Repeat the evaluations](#repeat-the-evaluations) |
| Compare your method with ours | [Add your own method](#compare-your-own-method) |
| Test analytics without real students | [Simulated students](#simulated-students) |
| Work with results from real courses | [Export results](#export-results), then [Run a study](#run-a-study) |

## Repeat the evaluations

You need Node.js 20.19 or newer. A database or AI model is not needed.

```bash
npm --prefix backend ci
npm --prefix evaluation run report           # seconds
npm --prefix evaluation run recommendation   # about a minute
git diff --stat                              # lists nothing if every result is the same
```

| Evaluation | Data | Explained in |
|---|---|---|
| Search, tutor, quiz generator | An open textbook, 90 questions, labels by two people | [evaluation/README.md](../evaluation/README.md) |
| Recommendations | Simulated students | [evaluation/recommendation/README.md](../evaluation/recommendation/README.md) |
| Prediction of the next answer | Simulated students | [backend/ml/README.md](../backend/ml/README.md) |

Read the limits on these pages before you use a number. The most important ones:

- Two of the authors made the labels, in two rounds. Agreement was low in the first.
- Simulated students show whether a calculation works, **not whether anyone learns more**.
- The tutor and quiz generator were tested with one small model and few questions.

## Compare your own method

| Part | Where to add it |
|---|---|
| Ranking of text | [A retrieval strategy](DEVELOPER.md#add-a-retrieval-strategy) |
| Embedding model or service | [An embedding provider](DEVELOPER.md#add-an-embedding-provider) |
| Vector database | [A vector backend](RETRIEVAL.md#adding-a-vector-database) |
| Recommendations | [A recommender](DEVELOPER.md#add-a-recommender) |
| Mastery score | [A mastery model](DEVELOPER.md#use-another-mastery-model) |

The evaluations run the application's own code, so what you measure is what users would get.

To use **your own texts and questions**, replace `evaluation/corpus/`, `evaluation/questions.json` and everything made from them. [Make new outputs](../evaluation/README.md#make-new-outputs) lists the commands. New passages need new labels.

## Simulated students

```bash
cd backend
npm run synthetic -- --seed 42 --out data.json   # a file, without a database
npm run synthetic -- --seed 42                   # in the database, to look at on the website
npm run synthetic -- --cleanup synth-42          # removes it again
```

The same seed, sizes and version always give the same data. [ANALYTICS.md](ANALYTICS.md#synthetic-data) describes the model of a student and its assumptions. The true strength of each student is known, so you can measure whether a method finds it.

## Export results

```bash
cd backend
npm run kt:dataset:export -- --seed 42            # simulated students
npm run kt:dataset:export -- --exclude-synthetic  # real results from your database
```

This writes one row for each quiz answer or marked assignment, with what came before it. Names, email addresses, dates and ids are left out. [The columns](../backend/ml/README.md#columns) are described with the models that use them.

**Leaving out names does not make data anonymous.** Read [Before sharing real data](../backend/ml/README.md#before-sharing-real-data) first.

Conversations, searches and opened materials are stored too, but there is no export for them.

## Run a study

1. **Get permission first**: from your ethics committee or whoever decides at your institution, and from the teacher of the course.
2. **Ask the students.** Tell them what is [stored and sent elsewhere](PRIVACY.md). Taking part must be voluntary and must not affect marks. SyncAcademy has no page for consent, so keep a list of who agreed.
3. **Use a separate installation** with its own database, and with Ollama and local files, so that nothing leaves your server.
4. **Fix the set-up.** Write down the commit, the models and the settings in `backend/.env`, and don't change them during the study. Each tutor answer is stored with the settings that made it.
5. **Tag materials and quiz questions with topics** before the start. Without topics there are no mastery scores or recommendations.
6. **Try it** with the demo accounts, then remove the demo data or start with an empty database.
7. **Afterwards,** export the results. The export contains every student in the database, so first remove those who did not agree or left the study ([how](PRIVACY.md#deleting-data)).

Whether students learn more with SyncAcademy has not been studied. To find out, you need a design with a comparison group or a test before and after. Usage counts and scores inside the system can't show it.

## Cite

[CITATION.cff](../CITATION.cff) has the details. Please also name the version or commit you used.
