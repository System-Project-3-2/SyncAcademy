// SPDX-License-Identifier: MIT
import mongoose from "mongoose";

const materialChunkSchema = new mongoose.Schema(
  {
    materialId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Material",
      required: true,
      index: true,
    },
    chunkText: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    // The fields below are missing on chunks saved by older versions
    embeddingModel: String, // only vectors from the same model can be compared
    embeddingDimension: Number,
    position: Number, // place in the material, from 0
    page: Number, // first page or slide, from 1. Unknown for Word files
    pageEnd: Number, // last page or slide
    pageType: { type: String, enum: ["page", "slide"] },
  },
  { timestamps: true },
);

const MaterialChunk = mongoose.model("MaterialChunk", materialChunkSchema);

export default MaterialChunk;
