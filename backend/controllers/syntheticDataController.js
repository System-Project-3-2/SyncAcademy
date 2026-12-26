// SPDX-License-Identifier: MIT
/**
 * Synthetic Data Controller
 * Generates and removes synthetic courses, students and results (admin only).
 * The work is done in backend/synthetic, which scripts/syntheticData.js uses too.
 */
import crypto from "node:crypto";
import { buildDataset } from "../synthetic/dataset.js";
import { removeDataset, saveDataset, toNamespace } from "../synthetic/store.js";

const DEFAULT_PASSWORD = "password123";

/**
 * @route POST /api/admin/synthetic-data/generate
 * @access Admin only
 */
export const generateSyntheticData = async (req, res) => {
  try {
    const { namespace, seed, password, realFileMode, ...sizes } = req.body || {};
    const dataset = buildDataset({
      ...sizes,
      seed: String(seed ?? "").trim() || crypto.randomInt(1_000_000_000),
    });
    const ns = toNamespace(namespace) || `synth-${Date.now()}`;

    const saved = await saveDataset({
      dataset,
      namespace: ns,
      password: String(password || DEFAULT_PASSWORD),
      realFiles: Boolean(realFileMode),
    });
    res.status(201).json({
      message: "Synthetic dataset generated successfully",
      synthetic: true,
      namespace: ns,
      seed: dataset.seed,
      checksum: dataset.checksum,
      realFileMode: Boolean(realFileMode),
      ...saved,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
};

/**
 * Delete all synthetic data generated under a namespace.
 * @route POST /api/admin/synthetic-data/cleanup
 * @access Admin only
 */
export const cleanupSyntheticData = async (req, res) => {
  try {
    const { namespace, confirm } = req.body || {};
    const ns = toNamespace(namespace);
    if (!ns) return res.status(400).json({ message: "Namespace is required" });
    if (confirm !== true) {
      return res.status(400).json({ message: "Cleanup requires explicit confirmation" });
    }

    res.json({
      message: `Synthetic data cleaned for namespace '${ns}'`,
      namespace: ns,
      summary: await removeDataset(ns),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
