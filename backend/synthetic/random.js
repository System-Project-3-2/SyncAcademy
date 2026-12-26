// SPDX-License-Identifier: MIT
/** Random numbers that are the same for the same seed. Not for security. */
import crypto from "node:crypto";

/**
 * @param {string} seed - A different text gives an unrelated sequence, so each student can
 *   have their own and doesn't change when others are added.
 */
export const createRandom = (seed) => {
  let state = crypto.createHash("sha256").update(String(seed)).digest().readUInt32LE(0);

  /** Mulberry32: a number from 0 up to, not including, 1. */
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (low, high) => low + next() * (high - low);

  return {
    next,
    between,
    pick: (items) => items[Math.floor(next() * items.length)],
    shuffle: (items) => {
      const result = [...items];
      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    },
    /** Box-Muller. */
    normal: (mean, deviation) =>
      mean + deviation * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  };
};
