# SPDX-License-Identifier: MIT
"""Two sequence models, and how a student's history becomes their input."""

from __future__ import annotations

import numpy as np
import pandas as pd
import torch
from torch import nn

BEHAVIOUR = 5  # start, correct, wrong, share of the longest time, hint
LONGEST_SECONDS = 600
QUESTION = ("topic", "difficulty", "source")


def build_vocabulary(train: pd.DataFrame) -> dict[str, dict[str, int]]:
    """A number for each known text. 0 is empty, 1 is unknown."""
    return {
        name: {value: i for i, value in enumerate(sorted(train[name].unique()), start=2)}
        for name in QUESTION
    }


def encode(data: pd.DataFrame, vocabulary, wanted, length: int, with_behaviour: bool = True):
    """Inputs for the rows of `data` where `wanted` is true, in their order.

    The history of a row is the last `length` results of the same student and course at an
    earlier moment, so the answers of one quiz are not part of each other's history. The
    first step is an empty start, and the empty steps come after the history.
    """
    wanted = np.asarray(wanted, dtype=bool)
    question = np.stack(
        [data[name].map(vocabulary[name]).fillna(1).to_numpy(dtype=np.int64) for name in QUESTION],
        axis=1,
    )
    correct = data["correct"].to_numpy(dtype=np.float32)
    seconds = np.clip(data["seconds"].to_numpy(dtype=np.float32) / LONGEST_SECONDS, 0, 1)
    hint = data["hint"].to_numpy(dtype=np.float32)
    behaviour = np.stack([np.zeros_like(correct), correct, 1 - correct, seconds, hint], axis=1)
    if not with_behaviour:
        behaviour[:, 3:] = 0

    target = np.cumsum(wanted) - 1
    count = int(wanted.sum())
    past_question = np.zeros((count, length + 1, len(QUESTION)), dtype=np.int64)
    past_behaviour = np.zeros((count, length + 1, BEHAVIOUR), dtype=np.float32)
    past_behaviour[:, 0, 0] = 1
    steps = np.ones(count, dtype=np.int64)

    days = data["day"].to_numpy()
    for rows in data.groupby(["student", "course"], sort=False).indices.values():
        rows = rows[np.argsort(days[rows], kind="stable")]
        earlier = np.searchsorted(days[rows], days[rows], side="left")
        for row, end in zip(rows, earlier, strict=True):
            if not wanted[row]:
                continue
            history = rows[max(0, end - length) : end]
            i = target[row]
            steps[i] = len(history) + 1
            past_question[i, 1 : steps[i]] = question[history]
            past_behaviour[i, 1 : steps[i]] = behaviour[history]
    return tuple(
        torch.from_numpy(a) for a in (past_question, past_behaviour, steps, question[wanted])
    )


class SequenceModel(nn.Module):
    """Reads the history, and gives the chance (as a logit) for the next question."""

    def __init__(self, kind: str, sizes: list[int], length: int, width: int = 64):
        super().__init__()
        self.kind = kind
        self.embeddings = nn.ModuleList(nn.Embedding(size, width, padding_idx=0) for size in sizes)
        self.behaviour = nn.Linear(BEHAVIOUR, width)
        if kind == "lstm":
            self.reader = nn.LSTM(width, width, batch_first=True)
        elif kind == "transformer":
            self.position = nn.Embedding(length + 1, width)
            layer = nn.TransformerEncoderLayer(
                width, nhead=4, dim_feedforward=width * 2, dropout=0.1, batch_first=True
            )
            self.reader = nn.TransformerEncoder(layer, num_layers=2, enable_nested_tensor=False)
        else:
            raise ValueError(f"Unknown model: {kind}")
        self.head = nn.Sequential(
            nn.Linear(width * 2, width), nn.ReLU(), nn.Dropout(0.1), nn.Linear(width, 1)
        )

    def embed(self, question):
        return sum(layer(question[..., i]) for i, layer in enumerate(self.embeddings))

    def forward(self, past_question, past_behaviour, steps, question):
        x = self.embed(past_question) + self.behaviour(past_behaviour)
        if self.kind == "lstm":
            # The empty steps are at the end, so they can't change the step that is used
            read, _ = self.reader(x)
        else:
            place = torch.arange(x.shape[1], device=x.device)
            read = self.reader(
                x + self.position(place), src_key_padding_mask=place >= steps[:, None]
            )
        last = read[torch.arange(len(steps), device=x.device), steps - 1]
        return self.head(torch.cat([last, self.embed(question)], dim=1)).squeeze(1)


def build_model(kind: str, vocabulary, length: int) -> SequenceModel:
    return SequenceModel(kind, [len(vocabulary[name]) + 2 for name in QUESTION], length)


@torch.no_grad()
def predict(model: SequenceModel, inputs, batch: int = 1024) -> np.ndarray:
    model.eval()
    chances = [
        torch.sigmoid(model(*(t[i : i + batch] for t in inputs)))
        for i in range(0, len(inputs[0]), batch)
    ]
    return torch.cat(chances).numpy()
