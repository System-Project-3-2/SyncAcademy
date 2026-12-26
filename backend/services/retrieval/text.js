// SPDX-License-Identifier: MIT
/** Splits text into the words used by lexical matching (the gate and BM25). */

const STOP_WORDS = new Set(
  `a an and are as at be by for from how in is it of on or that the this to was were what when where
  which with why your you`.split(/\s+/),
);

export const tokenize = (text) =>
  ((text || "").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter(
    (word) => word.length >= 2 && !STOP_WORDS.has(word),
  );
