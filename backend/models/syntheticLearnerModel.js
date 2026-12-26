// SPDX-License-Identifier: MIT
import mongoose from "mongoose";

/**
 * The true strengths of a synthetic student in one course: the ground truth that weak-topic
 * detection is compared with. The application itself never reads it.
 */
const syntheticLearnerSchema = new mongoose.Schema({
  namespace: { type: String, required: true, index: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  ability: { type: Number, required: true },
  learningRate: { type: Number, required: true },
  topics: [
    {
      _id: false,
      topicId: { type: String, required: true },
      strength: { type: Number, required: true },
      skillAtStart: { type: Number, required: true },
      skillAtEnd: { type: Number, required: true },
    },
  ],
});

syntheticLearnerSchema.index({ student: 1, course: 1 }, { unique: true });

const SyntheticLearner = mongoose.model("SyntheticLearner", syntheticLearnerSchema);

export default SyntheticLearner;
