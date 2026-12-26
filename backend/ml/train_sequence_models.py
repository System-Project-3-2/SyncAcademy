# SPDX-License-Identifier: MIT
"""Trains an LSTM and a Transformer on the same data, parts and scores as the baselines.

Needs PyTorch: pip install -r ml/requirements-torch.txt

    python ml/train_sequence_models.py --data ml/data/generated/results.csv
"""

from __future__ import annotations

import argparse
import copy
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import log_loss

from kt_data import TARGET, TESTS, evaluate, load_results, save_run, split_results
from sequence_kt_models import build_model, build_vocabulary, encode, predict

VARIANTS = {
    "LSTM": ("lstm", True),
    "LSTM without time and hints": ("lstm", False),
    "Transformer": ("transformer", True),
    "Transformer without time and hints": ("transformer", False),
}


def train_model(model, inputs, truth, validation, validation_truth, args):
    """Keeps the epoch that is best on the validation part."""
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
    loss_of = torch.nn.BCEWithLogitsLoss()
    order = torch.Generator().manual_seed(args.seed)
    best, best_loss, best_epoch = None, np.inf, 0
    for epoch in range(1, args.epochs + 1):
        model.train()
        for rows in torch.randperm(len(truth), generator=order).split(args.batch_size):
            optimizer.zero_grad()
            loss_of(model(*(t[rows] for t in inputs)), truth[rows]).backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
        loss = log_loss(validation_truth, predict(model, validation), labels=[0, 1])
        print(f"  epoch {epoch}: validation log loss {loss:.4f}")
        if loss < best_loss:
            best, best_loss, best_epoch = copy.deepcopy(model.state_dict()), loss, epoch
    model.load_state_dict(best)
    return best_epoch


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="ml/data/generated/results.csv")
    parser.add_argument("--out", default="ml/reports/sequence")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=256)
    parser.add_argument("--length", type=int, default=40, help="longest history, in results")
    parser.add_argument("--lr", type=float, default=0.001)
    args = parser.parse_args()

    data = load_results(args.data)
    parts = split_results(data, args.seed)
    vocabulary = build_vocabulary(parts["train"])
    truth = torch.tensor(parts["train"][TARGET].to_numpy(), dtype=torch.float32)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    predictions, epochs = {}, {}
    for name, (kind, with_behaviour) in VARIANTS.items():
        print(name)
        torch.manual_seed(args.seed)
        # History comes from all of the data, as each row only sees what was before it
        inputs = {
            part: encode(data, vocabulary, data.index.isin(rows.index), args.length, with_behaviour)
            for part, rows in parts.items()
        }
        model = build_model(kind, vocabulary, args.length)
        epochs[name] = train_model(
            model, inputs["train"], truth, inputs["validation"], parts["validation"][TARGET], args
        )
        predictions[name] = {test: predict(model, inputs[test]) for test in TESTS}
        torch.save(
            {
                "kind": kind,
                "with_behaviour": with_behaviour,
                "length": args.length,
                "vocabulary": vocabulary,
                "state": model.state_dict(),
            },
            out / f"{name.lower().replace(' ', '-')}.pt",
        )

    metrics = evaluate(parts, predictions, args.seed)
    settings = {**vars(args), "bestEpochs": epochs, "torch": torch.__version__}
    save_run(out, metrics, parts, args.data, settings)


if __name__ == "__main__":
    main()
