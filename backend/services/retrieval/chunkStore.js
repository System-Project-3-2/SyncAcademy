// SPDX-License-Identifier: MIT
/**
 * Loads the chunks of the materials that a user may read, and no others.
 *
 * Reading chunks from the database takes far longer than searching them, so they
 * stay in memory per material. Which materials are permitted is never cached: it
 * is read again for every question, so a change of access applies at once.
 */
import Material from "../../models/materialModel.js";
import MaterialChunk from "../../models/materialChunkModel.js";
import { tokenize } from "./text.js";

const MAX_CACHED_CHUNKS = 100_000; // about 300 MB with 384 dimensions

/** materialId → { version, content: Promise<Content>, size }. Least recently used first. */
const cache = new Map();

export const clearChunkCache = () => cache.clear();

/** Free the memory of a deleted material. */
export const forgetMaterial = (materialId) => cache.delete(String(materialId));

/** Unit vectors, so that comparing two of them is a plain dot product. */
export const toUnitVector = (values) => {
  const vector = Float32Array.from(values);
  let sum = 0;
  for (const value of vector) sum += value * value;
  const length = Math.sqrt(sum);
  if (length > 0) for (let i = 0; i < vector.length; i += 1) vector[i] /= length;
  return vector;
};

/** The chunks of one material, plus a word index that is built when first needed. */
class Content {
  chunks = [];
  #words = null;

  add(chunk) {
    this.chunks.push(chunk);
  }

  sort() {
    // Chunks saved before positions were recorded keep the order they were added in
    this.chunks.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || (a.id < b.id ? -1 : 1));
    return this;
  }

  /** @returns {{lengths: number[], postings: Map<string, number[]>}} postings hold [chunk, count, ...] */
  get words() {
    if (this.#words) return this.#words;
    const lengths = [];
    const postings = new Map();
    this.chunks.forEach((chunk, index) => {
      const counts = new Map();
      const tokens = tokenize(chunk.text);
      for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1);
      for (const [token, count] of counts) {
        if (!postings.has(token)) postings.set(token, []);
        postings.get(token).push(index, count);
      }
      lengths.push(tokens.length);
    });
    this.#words = { lengths, postings };
    return this.#words;
  }
}

const toChunk = (id, chunk) => ({
  id,
  text: chunk.chunkText,
  vector: toUnitVector(chunk.embedding),
  embeddingModel: chunk.embeddingModel,
  position: chunk.position,
  page: chunk.page,
  pageEnd: chunk.pageEnd,
  pageType: chunk.pageType,
});

/**
 * The same structure as loadPermittedChunks(), from data that isn't in the database.
 * @param {Array<{material: object, chunks: Array<object>}>} items - with MaterialChunk
 *   fields, and a string `id` for each chunk
 */
export const createLibrary = (items) =>
  items.map(({ material, chunks }) => {
    const content = new Content();
    for (const chunk of chunks) content.add(toChunk(chunk.id, chunk));
    return { material, content: content.sort() };
  });

const readContents = async (ids) => {
  const contents = new Map(ids.map((id) => [id, new Content()]));
  const cursor = MaterialChunk.find({ materialId: { $in: ids } })
    .select("materialId chunkText embedding embeddingModel position page pageEnd pageType")
    .lean()
    .cursor({ batchSize: 1000 });
  for await (const chunk of cursor) {
    contents.get(chunk.materialId.toString()).add(toChunk(chunk._id.toString(), chunk));
  }
  for (const content of contents.values()) content.sort();
  return contents;
};

const removeOldest = (inUse) => {
  let total = 0;
  for (const { size } of cache.values()) total += size;
  for (const [id, { size }] of cache) {
    if (total <= MAX_CACHED_CHUNKS) return;
    if (inUse.has(id)) continue;
    cache.delete(id);
    total -= size;
  }
};

const loadContents = async (materials) => {
  const missing = [];
  const wanted = materials.map((material) => {
    const id = material._id.toString();
    // Saving a material or re-embedding its chunks changes this date
    const version = material.updatedAt?.getTime();
    let entry = cache.get(id);
    if (entry?.version === version) {
      cache.delete(id); // added again below as the most recently used
    } else {
      entry = { version, size: 0 };
      missing.push([id, entry]);
    }
    cache.set(id, entry);
    return entry;
  });

  if (missing.length > 0) {
    const reading = readContents(missing.map(([id]) => id));
    for (const [id, entry] of missing) entry.content = reading.then((all) => all.get(id));
    // Every waiting request sees the failure through its own await below
    for (const [, entry] of missing) entry.content.catch(() => {});

    const forget = (id, entry) => cache.get(id) === entry && cache.delete(id);
    try {
      const contents = await reading;
      for (const [id, entry] of missing) {
        entry.size = contents.get(id).chunks.length;
        // An empty material may still be receiving its chunks
        if (entry.size === 0) forget(id, entry);
      }
    } catch (error) {
      for (const [id, entry] of missing) forget(id, entry);
      throw error;
    }
    removeOldest(new Set(materials.map((m) => m._id.toString())));
  }
  return Promise.all(wanted.map((entry) => entry.content));
};

/** Materials inside a scope from buildMaterialScope(). */
export const findMaterials = (materialScope) => {
  // Required, so a caller can't search every course by leaving it out
  if (!materialScope) throw new Error("materialScope is required");
  return Material.find(materialScope)
    .select("title courseTitle courseNo type fileUrl originalFileName updatedAt")
    .sort({ _id: 1 })
    .lean();
};

/** @returns {Promise<Array<{material: object, content: Content}>>} */
export const loadPermittedChunks = async (materialScope) => {
  const materials = await findMaterials(materialScope);
  const contents = await loadContents(materials);
  return materials.map((material, i) => ({ material, content: contents[i] }));
};
