# SPDX-License-Identifier: MIT
import csv
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from kt_data import FEATURES, NUMERIC, evaluate, load_results, split_results  # noqa: E402
from train_baselines import build_models, rule_chances  # noqa: E402


def make_results(students=40, moments=30, seed=1) -> pd.DataFrame:
    """Two answers at each moment, by students who differ in how much they know."""
    rng = np.random.default_rng(seed)
    rows = []
    for s in range(students):
        level = rng.uniform(0.2, 0.9)
        for m in range(moments):
            for q in range(2):
                rows.append(
                    {
                        "student": f"student-{s:04}",
                        "course": "course-0001",
                        "topic": ["arrays", "NA"][q],
                        "question": f"question-{m}-{q}",
                        "source": "quiz",
                        "difficulty": "easy",
                        "day": m + s / 1000,
                        "correct": int(rng.random() < level),
                        "score": 1,
                        "seconds": 30,
                        "hint": 0,
                        "synthetic": 1,
                        **{name: level for name in NUMERIC},
                        "topic_attempts_total_before": m,
                        "overall_attempts_total_before": 2 * m,
                        "days_since_topic_practice": 1 if m else None,
                    }
                )
    return pd.DataFrame(rows)


class SplitTest(unittest.TestCase):
    def setUp(self):
        self.parts = split_results(make_results(), seed=42)

    def test_new_students_are_not_in_training_or_validation(self):
        seen = set(self.parts["train"]["student"]) | set(self.parts["validation"]["student"])
        new = set(self.parts["new"]["student"])
        self.assertEqual(len(new), 8)
        self.assertFalse(seen & new)

    def test_training_comes_before_validation_and_validation_before_the_tests(self):
        last = {name: part["day"].max() for name, part in self.parts.items()}
        first = {name: part["day"].min() for name, part in self.parts.items()}
        self.assertLess(last["train"], first["validation"])
        self.assertLess(last["validation"], min(first["later"], first["new"]))

    def test_too_little_data_is_explained(self):
        with self.assertRaisesRegex(SystemExit, "Too few results"):
            split_results(make_results(students=3, moments=4), seed=42)


class FeatureTest(unittest.TestCase):
    def test_no_identity_and_nothing_about_the_answer_is_an_input(self):
        forbidden = {"student", "course", "question", "day"}
        forbidden |= {"correct", "score", "seconds", "hint", "synthetic"}
        self.assertFalse(forbidden & set(FEATURES))

    def test_models_give_the_same_chance_whoever_the_student_is(self):
        data = make_results()
        renamed = data.assign(student="someone", correct=1 - data["correct"], seconds=1, hint=1)
        for name, model in build_models(seed=42).items():
            with self.subTest(name):
                model.fit(data[FEATURES], data["correct"])
                np.testing.assert_array_equal(
                    model.predict_proba(data[FEATURES]), model.predict_proba(renamed[FEATURES])
                )

    def test_unknown_topics_and_missing_days_are_accepted(self):
        data = make_results()
        new = data.head(5).assign(topic="never seen", days_since_topic_practice=np.nan)
        for model in build_models(seed=42).values():
            model.fit(data[FEATURES], data["correct"])
            self.assertTrue(np.isfinite(model.predict_proba(new[FEATURES])).all())
        for chance in rule_chances(data, new).values():
            self.assertTrue(np.isfinite(chance).all())


class ScoreTest(unittest.TestCase):
    def test_perfect_and_constant_predictions(self):
        parts = split_results(make_results(), seed=42)
        predictions = {
            "perfect": {t: parts[t]["correct"].to_numpy() for t in ("later", "new")},
            "constant": {t: np.full(len(parts[t]), 0.5) for t in ("later", "new")},
        }
        metrics = evaluate(parts, predictions, seed=42)
        auc = metrics[metrics["group"] == "all"].groupby("model")["auc"].unique()
        self.assertEqual(list(auc["perfect"]), [1.0])
        self.assertEqual(list(auc["constant"]), [0.5])


class LoadTest(unittest.TestCase):
    def test_text_that_looks_empty_stays_text(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "results.csv"
            make_results().to_csv(path, index=False, quoting=csv.QUOTE_MINIMAL)
            data = load_results(path)
        self.assertEqual(set(data["topic"]), {"arrays", "NA"})
        self.assertTrue(data["days_since_topic_practice"].isna().any())


if __name__ == "__main__":
    unittest.main()
