# SPDX-License-Identifier: MIT
"""Reading, splitting and scoring, shared by the baselines and the sequence models."""

from __future__ import annotations

import json
import platform
from importlib.metadata import version
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)

TARGET = "correct"

# Known before the student answers. `score`, `seconds` and `hint` describe the answer
# itself, and `student` and `course` say who and where, so none of them are inputs.
CATEGORICAL = ["topic", "difficulty", "source"]
NUMERIC = [
    "topic_attempts_total_before",
    "topic_acc_total_before",
    "topic_hint_rate_total_before",
    "topic_weighted_acc_total_before",
    "topic_trend_slope_before",
    "topic_mastery_before",
    "overall_attempts_total_before",
    "overall_acc_total_before",
    "days_since_topic_practice",
    *[
        f"topic_{name}_last_{window}"
        for window in (3, 5, 10)
        for name in ("acc", "hint_rate", "weighted_acc", "avg_time")
    ],
]
FEATURES = CATEGORICAL + NUMERIC

TEXT = ["student", "course", "question", *CATEGORICAL]
OTHER = ["day", TARGET, "score", "seconds", "hint", "synthetic"]

TESTS = {"later": "Known students, later results", "new": "New students, later results"}


def load_results(path: str | Path) -> pd.DataFrame:
    """The rows of results.csv, from old to new."""
    path = Path(path)
    if not path.exists():
        raise SystemExit(f"{path} does not exist. Make it with: npm run kt:dataset:export -- --seed 42")
    # Only the days column can be empty. A topic called "NA" stays text.
    data = pd.read_csv(
        path,
        dtype={name: str for name in TEXT},
        keep_default_na=False,
        na_values={"days_since_topic_practice": [""]},
    )
    missing = set(TEXT + OTHER + NUMERIC) - set(data.columns)
    if missing:
        raise SystemExit(f"{path} has no column {', '.join(sorted(missing))}")
    return data.sort_values("day", kind="stable").reset_index(drop=True)


def split_results(data: pd.DataFrame, seed: int, new_share: float = 0.2) -> dict[str, pd.DataFrame]:
    """Splits by time and by student.

    A share of the students is kept out of training. The first 70% of the time-ordered
    results is for training, the next 15% for validation and the last 15% for testing.
    Results of one moment stay together. Both tests cover the same period.
    """
    students = np.array(sorted(data["student"].unique()))
    count = max(1, round(len(students) * new_share))
    new = data["student"].isin(np.random.default_rng(seed).permutation(students)[:count])
    train_end, validation_end = data["day"].quantile([0.70, 0.85], interpolation="lower")

    parts = {
        "train": data[~new & (data["day"] < train_end)],
        "validation": data[~new & (data["day"] >= train_end) & (data["day"] < validation_end)],
        "later": data[~new & (data["day"] >= validation_end)],
        "new": data[new & (data["day"] >= validation_end)],
    }
    for name, part in parts.items():
        if len(part) < 20 or part[TARGET].nunique() < 2:
            raise SystemExit(
                f"Too few results: the {name} part has {len(part)} and needs at least 20, "
                "with both correct and wrong ones."
            )
    return parts


def score(truth: np.ndarray, chance: np.ndarray) -> dict[str, float]:
    chance = np.clip(chance, 1e-6, 1 - 1e-6)
    both = len(np.unique(truth)) == 2
    bins = np.minimum((chance * 10).astype(int), 9)
    calibration = sum(
        abs(chance[bins == b].mean() - truth[bins == b].mean()) * (bins == b).mean()
        for b in np.unique(bins)
    )
    return {
        "auc": roc_auc_score(truth, chance) if both else np.nan,
        "pr_auc": average_precision_score(truth, chance) if both else np.nan,
        "accuracy": accuracy_score(truth, chance >= 0.5),
        "log_loss": log_loss(truth, chance, labels=[0, 1]),
        "brier": brier_score_loss(truth, chance),
        "calibration_error": calibration,
    }


def auc_interval(part: pd.DataFrame, chance: np.ndarray, seed: int, rounds: int = 300):
    """95% interval of the AUC, from drawing whole students again and again."""
    truth = part[TARGET].to_numpy()
    rows = list(part.groupby("student").indices.values())
    rng = np.random.default_rng(seed)
    values = []
    for _ in range(rounds):
        drawn = np.concatenate([rows[i] for i in rng.integers(len(rows), size=len(rows))])
        if len(np.unique(truth[drawn])) == 2:
            values.append(roc_auc_score(truth[drawn], chance[drawn]))
    return np.quantile(values, [0.025, 0.975])


def evaluate(parts, predictions, seed: int) -> pd.DataFrame:
    """Scores of each model on each test, in total and by how much is known of the topic.

    `predictions` is {model: {"later": chances, "new": chances}}.
    """
    rows = []
    for test in TESTS:
        part = parts[test]
        truth = part[TARGET].to_numpy()
        known = part["topic_attempts_total_before"].to_numpy()
        groups = {
            "all": np.ones(len(part), dtype=bool),
            "no earlier result on the topic": known == 0,
            "1 to 4 earlier results": (known >= 1) & (known <= 4),
            "5 or more earlier results": known >= 5,
        }
        for model, chances in predictions.items():
            chance = np.asarray(chances[test], dtype=float)
            for group, mask in groups.items():
                if not mask.any():
                    continue
                row = {"test": test, "group": group, "model": model, "results": int(mask.sum())}
                row.update(score(truth[mask], chance[mask]))
                if group == "all":
                    row["auc_low"], row["auc_high"] = auc_interval(part, chance, seed)
                rows.append(row)
    return pd.DataFrame(rows)


def save_run(folder: str | Path, metrics: pd.DataFrame, parts, data_path, settings: dict) -> None:
    """Writes metrics.csv and run.json, and prints the main table."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    metrics.round(4).to_csv(folder / "metrics.csv", index=False)

    description = Path(data_path).with_name("dataset.json")
    run = {
        "dataset": json.loads(description.read_text("utf-8")) if description.exists() else None,
        "settings": settings,
        "parts": {
            name: {
                "results": len(part),
                "students": int(part["student"].nunique()),
                "shareCorrect": round(float(part[TARGET].mean()), 4),
            }
            for name, part in parts.items()
        },
        "versions": {
            "python": platform.python_version(),
            **{name: version(name) for name in ("numpy", "pandas", "scikit-learn")},
        },
    }
    (folder / "run.json").write_text(json.dumps(run, indent=2) + "\n", "utf-8")

    for test, title in TESTS.items():
        rows = metrics[(metrics["test"] == test) & (metrics["group"] == "all")]
        print(f"\n{title} ({len(parts[test])} results)")
        columns = ["model", "auc", "auc_low", "auc_high", "accuracy", "log_loss", "brier"]
        print(rows[columns].round(3).to_string(index=False))
    print(f"\nWritten to {folder}")
