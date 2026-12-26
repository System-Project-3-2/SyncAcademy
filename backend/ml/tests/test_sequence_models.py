# SPDX-License-Identifier: MIT
import sys
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from test_kt_data import make_results  # noqa: E402

LENGTH = 10


@unittest.skipUnless(find_spec("torch"), "PyTorch is not installed")
class SequenceTest(unittest.TestCase):
    def setUp(self):
        import torch

        from sequence_kt_models import build_model, build_vocabulary, encode, predict

        torch.manual_seed(1)
        self.torch, self.encode, self.predict = torch, encode, predict
        self.data = make_results(students=4, moments=8)
        self.vocabulary = build_vocabulary(self.data)
        self.models = {
            kind: build_model(kind, self.vocabulary, LENGTH) for kind in ("lstm", "transformer")
        }

    def chances(self, model, data, length=LENGTH):
        return self.predict(model, self.encode(data, self.vocabulary, [True] * len(data), length))

    def test_history_has_only_earlier_moments_of_the_same_student(self):
        _, behaviour, steps, _ = self.encode(
            self.data, self.vocabulary, [True] * len(self.data), LENGTH
        )
        moment = np.arange(len(self.data)) // 2 % 8
        np.testing.assert_array_equal(steps.numpy() - 1, np.minimum(moment * 2, LENGTH))
        third = self.data["correct"].to_numpy()[:4]
        np.testing.assert_array_equal(behaviour[4, 1:5, 1].numpy(), third)

    def test_the_answer_and_later_answers_do_not_change_a_chance(self):
        changed = self.data.copy()
        late = changed["day"] >= 5
        changed.loc[late, "correct"] = 1 - changed.loc[late, "correct"]
        changed.loc[late, ["seconds", "hint"]] = [500, 1]
        upto = (self.data["day"] < 6).to_numpy()
        for kind, model in self.models.items():
            with self.subTest(kind):
                before, after = self.chances(model, self.data), self.chances(model, changed)
                np.testing.assert_allclose(before[upto], after[upto], atol=1e-6)
                self.assertFalse(np.allclose(before[~upto], after[~upto], atol=1e-6))

    def test_empty_steps_do_not_change_a_chance(self):
        inputs = self.encode(self.data, self.vocabulary, [True] * len(self.data), LENGTH)
        short = inputs[2] <= 5
        few = [t[short] for t in inputs]
        cut = [few[0][:, :5], few[1][:, :5], few[2], few[3]]
        for kind, model in self.models.items():
            with self.subTest(kind):
                np.testing.assert_allclose(
                    self.predict(model, few), self.predict(model, cut), atol=1e-6
                )

    def test_a_saved_model_gives_the_same_chance(self):
        from sequence_inference import SequenceKTInference

        history, last = self.data.iloc[:14], self.data.iloc[14]
        for kind, model in self.models.items():
            with self.subTest(kind), tempfile.TemporaryDirectory() as folder:
                path = f"{folder}/model.pt"
                saved = {"kind": kind, "with_behaviour": True, "length": LENGTH}
                saved |= {"vocabulary": self.vocabulary, "state": model.state_dict()}
                self.torch.save(saved, path)
                question = {name: last[name] for name in ("topic", "difficulty", "source")}
                chance = SequenceKTInference(path).predict_next(history, question)
                self.assertAlmostEqual(chance, self.chances(model, self.data)[14], places=5)


if __name__ == "__main__":
    unittest.main()
