# SPDX-License-Identifier: MIT
"""Predicts whether a student's next result is correct, with simple rules and two models.

    python ml/train_baselines.py --data ml/data/generated/results.csv
"""

from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import make_column_transformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from kt_data import (
    CATEGORICAL,
    FEATURES,
    NUMERIC,
    TARGET,
    TESTS,
    evaluate,
    load_results,
    save_run,
    split_results,
)


def build_models(seed: int) -> dict:
    return {
        "Logistic regression": make_pipeline(
            make_column_transformer(
                (OneHotEncoder(handle_unknown="ignore"), CATEGORICAL),
                (
                    make_pipeline(
                        SimpleImputer(add_indicator=True, keep_empty_features=True),
                        StandardScaler(),
                    ),
                    NUMERIC,
                ),
            ),
            LogisticRegression(max_iter=2000),
        ),
        "Gradient boosting": make_pipeline(
            make_column_transformer(
                (
                    OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1),
                    CATEGORICAL,
                ),
                ("passthrough", NUMERIC),
            ),
            HistGradientBoostingClassifier(
                learning_rate=0.05,
                max_iter=150,
                max_leaf_nodes=15,
                l2_regularization=1.0,
                random_state=seed,
            ),
        ),
    }


def rule_chances(train: pd.DataFrame, part: pd.DataFrame) -> dict[str, np.ndarray]:
    """Chances from rules that need no training, or only averages of the training part."""
    share = train[TARGET].mean()
    topics = train.groupby("topic")[TARGET].mean()
    return {
        "Majority class": np.full(len(part), share),
        "Topic average": part["topic"].map(topics).fillna(share).to_numpy(),
        "Student average so far": np.where(
            part["overall_attempts_total_before"] > 0, part["overall_acc_total_before"], share
        ),
        "SyncAcademy mastery score": part["topic_mastery_before"].to_numpy(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="ml/data/generated/results.csv")
    parser.add_argument("--out", default="ml/reports/baselines")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    parts = split_results(load_results(args.data), args.seed)
    train, validation = parts["train"], parts["validation"]

    predictions: dict[str, dict] = {}
    for test in TESTS:
        for name, chance in rule_chances(train, parts[test]).items():
            predictions.setdefault(name, {})[test] = chance

    models = build_models(args.seed)
    # The score is not made as a chance of a correct answer. This turns it into one.
    models["Calibrated mastery score"] = None
    importance = []
    for name in models:
        if name == "Calibrated mastery score":
            columns = ["topic_mastery_before"]
            model = LogisticRegression().fit(validation[columns], validation[TARGET])
        else:
            columns = FEATURES
            fitted = models[name].fit(train[columns], train[TARGET])
            model = CalibratedClassifierCV(FrozenEstimator(fitted), method="sigmoid")
            model.fit(validation[columns], validation[TARGET])
            drop = permutation_importance(
                model,
                parts["later"][columns],
                parts["later"][TARGET],
                scoring="roc_auc",
                n_repeats=2,
                max_samples=min(4000, len(parts["later"])),
                random_state=args.seed,
            )
            importance += [
                {"model": name, "feature": feature, "auc_drop": value}
                for feature, value in zip(columns, drop.importances_mean, strict=True)
            ]
        models[name] = model
        predictions[name] = {t: model.predict_proba(parts[t][columns])[:, 1] for t in TESTS}

    metrics = evaluate(parts, predictions, args.seed)
    save_run(args.out, metrics, parts, args.data, {"seed": args.seed, "features": FEATURES})
    out = Path(args.out)
    pd.DataFrame(importance).sort_values(
        ["model", "auc_drop"], ascending=[True, False]
    ).round(4).to_csv(out / "feature_importance.csv", index=False)
    joblib.dump(models, out / "models.joblib")


if __name__ == "__main__":
    main()
