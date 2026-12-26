# Knowledge tracing: an offline research example

These scripts predict whether a student's next result is correct, from the results before it. They show how data from SyncAcademy can be used for research.

**The application does not use these models.** It uses the mastery score explained in [docs/ANALYTICS.md](../../docs/ANALYTICS.md). That score is one of the baselines here.

## Run it

You need Node.js (see the main README) and Python 3.12 or newer. No database is needed. In `backend/`:

```bash
npm ci
python -m venv .venv
source .venv/bin/activate                # Windows: .venv\Scripts\activate
pip install -r ml/requirements.txt

npm run kt:dataset:export -- --seed 42   # generated students, about 10 seconds
npm run kt:baseline:train                # under a minute
npm run test:ml
```

The sequence models also need PyTorch, which is a large download:

```bash
pip install -r ml/requirements-torch.txt
npm run kt:sequence:train
```

Data goes to `ml/data/` and results to `ml/reports/`. Neither is committed, because the commands make them again.

Options come after `--`, for example `npm run kt:baseline:train -- --data my/results.csv --out my/report --seed 7`.

## Export

`npm run kt:dataset:export` writes `results.csv` and `dataset.json` (origin, counts and checksum).

| Option | Meaning |
|---|---|
| `--seed 42` | Generated students instead of the database. The same seed gives the same file |
| `--students 1000` | Number of generated students |
| `--lookback-days 365` | From the database: how far back |
| `--exclude-synthetic` | From the database: leave out generated and demo students |
| `--out <folder>` | Default: `ml/data/generated` or `ml/data/database` |

Without `--seed`, results come from the database in `MONGO_URI`. The export only reads it.

### Columns

One row for each quiz answer or graded assignment, from old to new.

| Column | Meaning |
|---|---|
| `student`, `course`, `question` | Made-up names such as `student-0007`. From the database, they are given in a new random order at each export. `question` is empty for assignments |
| `topic` | Topic tag |
| `source` | `quiz` or `assignment` |
| `difficulty` | `easy`, `medium`, `hard` or `unknown` |
| `day` | Days since the first result in the file. No dates are exported |
| `correct` | 1 or 0. **The value to predict** |
| `score` | From 0 to 1. An assignment can have any value |
| `seconds`, `hint` | Time spent, and whether a hint was used |
| `synthetic` | 1 for generated and demo students |

The other columns describe what came **before** the result, for the same student in the same course. Answers of the same quiz are not part of each other's history.

| Column | Meaning |
|---|---|
| `topic_attempts_total_before`, `overall_attempts_total_before` | Number of earlier results, on the topic and in the course |
| `topic_acc_…`, `overall_acc_…` | Share correct |
| `topic_weighted_acc_…` | Share correct, where harder questions count more |
| `topic_hint_rate_…`, `topic_avg_time_…` | Share with a hint, and average seconds |
| `topic_trend_slope_before` | Whether results on the topic go up or down |
| `topic_mastery_before` | The mastery score at that moment. 0.5 without earlier results |
| `days_since_topic_practice` | Empty without earlier results on the topic |

`…_last_3`, `_last_5` and `_last_10` use only the newest results on the topic. Shares and averages are 0 without earlier results.

### Before sharing real data

Names, emails, ID numbers, dates and database ids are never exported. That does not make people impossible to recognise: someone who knows when a student took a quiz, or how they scored, may find their row. Topic tags are written by teachers, so read them. Follow your institution's rules on consent and data protection.

## How the models are tested

- **By time:** the first 70% of the results is for training, the next 15% for validation, the last 15% for testing.
- **By student:** 20% of the students are kept out of training and validation. The models are tested on known and on new students, over the same period.
- **Inputs:** topic, difficulty, kind of result, and the columns about earlier results. Never the student, the course, or the time and hints of the answer that is predicted. `ml/tests` and `tests/ktFeaturePipeline.test.js` check this.
- **Validation part:** calibrates the baselines, and chooses the epoch of the sequence models.

| Model | How it predicts |
|---|---|
| Majority class | The share correct in training, for everyone |
| Topic average | The share correct in training on the topic |
| Student average so far | The student's share correct in the course |
| SyncAcademy mastery score | `topic_mastery_before`, as it is |
| Calibrated mastery score | The same score, turned into a chance |
| Logistic regression, gradient boosting | Trained on all inputs |
| LSTM, Transformer | Trained on the last 40 results in the course, plus the topic, difficulty and kind of the next one |

`metrics.csv` has AUC (with a 95% interval, from drawing students), PR-AUC, accuracy, log loss, Brier score and calibration error, in total and by the number of earlier results on the topic. `run.json` has the settings and versions. `feature_importance.csv` shows how much the AUC drops when a column is shuffled.

## Results on generated data

Seed 42, 1000 students, 70,000 results. AUC with its 95% interval, and log loss (lower is better). 0.5 is the AUC of guessing.

| Model | Known students: AUC | Log loss | New students: AUC | Log loss |
|---|---|---|---|---|
| Majority class | 0.500 | 0.664 | 0.500 | 0.656 |
| Topic average | 0.493 (0.480 to 0.506) | 0.665 | 0.510 (0.485 to 0.537) | 0.656 |
| Student average so far | 0.625 (0.608 to 0.638) | 0.650 | 0.621 (0.592 to 0.651) | 0.650 |
| SyncAcademy mastery score | 0.646 (0.632 to 0.660) | 0.643 | 0.650 (0.621 to 0.677) | 0.638 |
| Calibrated mastery score | 0.646 (0.632 to 0.660) | 0.645 | 0.650 (0.621 to 0.677) | 0.641 |
| Logistic regression | 0.687 (0.673 to 0.701) | 0.613 | 0.686 (0.659 to 0.711) | 0.608 |
| Gradient boosting | **0.693** (0.681 to 0.707) | **0.608** | **0.692** (0.665 to 0.718) | **0.600** |
| LSTM | 0.655 (0.644 to 0.669) | 0.640 | 0.652 (0.623 to 0.676) | 0.637 |
| LSTM without time and hints | 0.652 (0.640 to 0.666) | 0.641 | 0.648 (0.619 to 0.673) | 0.638 |
| Transformer | 0.670 (0.659 to 0.684) | 0.623 | 0.666 (0.639 to 0.691) | 0.619 |
| Transformer without time and hints | 0.672 (0.661 to 0.685) | 0.622 | 0.667 (0.639 to 0.692) | 0.619 |

- There are 8520 results of 800 known students and 1990 of 200 new ones.
- The mastery score orders results better than the averages do. The trained models do better still, partly because they also know the difficulty of the question.
- The sequence models do not beat the simpler models here. They had one training run with one set of settings, so this is not a verdict on such models.
- The baselines were trained on Windows with Python 3.14, the sequence models in CI on Linux with Python 3.12 (about 6 minutes). Last digits can differ between computers.

**These numbers say nothing about real students.** The generator decides how students learn and guess, and the models learn those rules. They show that the pipeline works, and how the methods compare when the assumptions in [docs/ANALYTICS.md](../../docs/ANALYTICS.md) hold.

## Files

| File | Content |
|---|---|
| `kt_data.py` | Reading, splitting and scoring, shared by all models |
| `train_baselines.py` | Rules, logistic regression and gradient boosting |
| `train_sequence_models.py`, `sequence_kt_models.py` | LSTM and Transformer |
| `sequence_inference.py` | Uses a saved sequence model from Python |
| `templates/` | Blank forms for planning and reporting a study. None of them holds results |
