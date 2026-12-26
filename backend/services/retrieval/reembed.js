// SPDX-License-Identifier: MIT
import Material from "../../models/materialModel.js";
import MaterialChunk from "../../models/materialChunkModel.js";
import { embeddingConfig, embedPassage } from "../embeddingServices.js";
import { forgetMaterial } from "./chunkStore.js";

/**
 * Give chunks new vectors from the current embedding model, and record the model,
 * dimension and position. The text stays as it is. Safe to stop and run again:
 * finished materials are skipped.
 *
 * @param {object} [options]
 * @param {boolean} [options.all] - also redo chunks that already have the current model
 * @param {boolean} [options.dryRun] - only count
 * @param {(progress: {title: string, chunks: number}) => void} [options.onMaterial]
 * @returns {Promise<{model: string, materials: number, chunks: number}>}
 */
export const reembedChunks = async ({
  all = false,
  dryRun = false,
  onMaterial = () => {},
} = {}) => {
  const { vectorModel } = embeddingConfig();
  const outdated = all ? {} : { embeddingModel: { $ne: vectorModel } };
  const materialIds = await MaterialChunk.distinct("materialId", outdated);

  let total = 0;
  for (const materialId of materialIds) {
    const chunks = await MaterialChunk.find({ materialId })
      .select("chunkText position")
      .sort({ _id: 1 })
      .lean();
    total += chunks.length;
    if (!dryRun) {
      const updates = [];
      for (const [index, chunk] of chunks.entries()) {
        updates.push({
          updateOne: {
            filter: { _id: chunk._id },
            update: {
              $set: {
                ...(await embedPassage(chunk.chunkText)),
                position: chunk.position ?? index,
              },
            },
          },
        });
      }
      // Written together, so a material is never left with a mix for long
      await MaterialChunk.bulkWrite(updates);
      // The new date makes running servers load the new vectors
      await Material.updateOne({ _id: materialId }, { $set: { updatedAt: new Date() } });
      forgetMaterial(materialId);
    }
    const material = await Material.findById(materialId).select("title courseNo").lean();
    onMaterial({
      title: material ? `${material.courseNo} ${material.title}`.trim() : "(deleted material)",
      chunks: chunks.length,
    });
  }
  return { model: vectorModel, materials: materialIds.length, chunks: total };
};
