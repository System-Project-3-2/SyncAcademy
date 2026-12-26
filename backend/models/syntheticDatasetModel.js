// SPDX-License-Identifier: MIT
import mongoose from "mongoose";

/** How a synthetic dataset was made. The seed and sizes are enough to make it again. */
const syntheticDatasetSchema = new mongoose.Schema(
  {
    namespace: { type: String, required: true, unique: true },
    seed: { type: String, required: true },
    generatorVersion: { type: String, required: true },
    masteryVersion: { type: String, required: true },
    sizes: { type: mongoose.Schema.Types.Mixed, required: true },
    checksum: { type: String, required: true },
    endDate: { type: Date, required: true },
  },
  { timestamps: true },
);

const SyntheticDataset = mongoose.model("SyntheticDataset", syntheticDatasetSchema);

export default SyntheticDataset;
