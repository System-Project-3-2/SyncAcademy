# SPDX-License-Identifier: MIT
"""Uses a model saved by train_sequence_models.py. The application does not use it."""

from __future__ import annotations

import pandas as pd
import torch

from sequence_kt_models import build_model, encode, predict


class SequenceKTInference:
    def __init__(self, path: str):
        saved = torch.load(path, map_location="cpu", weights_only=True)
        self.vocabulary, self.length = saved["vocabulary"], saved["length"]
        self.with_behaviour = saved["with_behaviour"]
        self.model = build_model(saved["kind"], self.vocabulary, self.length)
        self.model.load_state_dict(saved["state"])

    def predict_next(self, history: pd.DataFrame, question: dict[str, str]) -> float:
        """The chance that a student answers `question` (topic, difficulty, source) correctly.

        `history` has the student's results in the course, with the columns of results.csv.
        """
        following = {
            "student": "s",
            "course": "c",
            "day": float("inf"),
            "correct": 0,
            "seconds": 0,
            "hint": 0,
            **question,
        }
        rows = [{**row, "student": "s", "course": "c"} for row in history.to_dict("records")]
        data = pd.DataFrame([*rows, following])[list(following)]
        wanted = [False] * len(rows) + [True]
        inputs = encode(data, self.vocabulary, wanted, self.length, self.with_behaviour)
        return float(predict(self.model, inputs)[0])
