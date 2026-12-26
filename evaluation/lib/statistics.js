// SPDX-License-Identifier: MIT
/** All random steps use a fixed seed, so the same data always gives the same numbers. */

const SEED = 20261226;
export const RESAMPLES = 10_000;

/** mulberry32 */
export const seededRandom =
  (seed = SEED) =>
  () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

/** The same items in a random order that depends only on the seed. */
export const shuffled = (items, seed) => {
  const random = seededRandom(seed);
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Value below which a share of the sorted data lies, with linear interpolation. */
export const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * share;
  const low = Math.floor(position);
  return sorted[low] + (position - low) * ((sorted[low + 1] ?? sorted[low]) - sorted[low]);
};

/** 95% percentile bootstrap interval of the mean, resampling questions. */
export const bootstrapInterval = (values) => {
  const random = seededRandom();
  const means = Array.from({ length: RESAMPLES }, () => {
    let sum = 0;
    for (let i = 0; i < values.length; i += 1) sum += values[Math.floor(random() * values.length)];
    return sum / values.length;
  });
  return [quantile(means, 0.025), quantile(means, 0.975)];
};

/** Two-sided paired randomisation test: could the signs of the differences be chance? */
export const pairedTest = (a, b) => {
  const differences = a.map((value, i) => value - b[i]);
  const observed = Math.abs(mean(differences));
  const random = seededRandom();
  let asLarge = 0;
  for (let r = 0; r < RESAMPLES; r += 1) {
    let sum = 0;
    for (const difference of differences) sum += random() < 0.5 ? difference : -difference;
    if (Math.abs(sum / differences.length) >= observed - 1e-12) asLarge += 1;
  }
  return (asLarge + 1) / (RESAMPLES + 1);
};

/** Holm's correction for testing several hypotheses. Keeps the order of the input. */
export const holm = (pValues) => {
  const order = pValues.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const adjusted = [];
  let highest = 0;
  order.forEach(([p, index], rank) => {
    highest = Math.max(highest, Math.min(1, p * (pValues.length - rank)));
    adjusted[index] = highest;
  });
  return adjusted;
};

/** 95% Wilson interval for `count` out of `total`. */
export const wilsonInterval = (count, total) => {
  const z = 1.959964;
  const share = count / total;
  const centre = share + z ** 2 / (2 * total);
  const spread = z * Math.sqrt((share * (1 - share)) / total + z ** 2 / (4 * total ** 2));
  const scale = 1 + z ** 2 / total;
  return [Math.max(0, (centre - spread) / scale), Math.min(1, (centre + spread) / scale)];
};

/**
 * Cohen's kappa. With `linear`, a disagreement counts by its distance on the scale
 * given by `categories`. Null when both people always gave one same answer.
 */
export const cohensKappa = (a, b, categories, linear = false) => {
  const n = a.length;
  const cost = (i, j) => (linear ? Math.abs(i - j) : Number(i !== j));
  const countOf = (values) => categories.map((c) => values.filter((v) => v === c).length / n);
  const [shareA, shareB] = [countOf(a), countOf(b)];
  let observed = 0;
  for (let k = 0; k < n; k += 1)
    observed += cost(categories.indexOf(a[k]), categories.indexOf(b[k])) / n;
  let expected = 0;
  shareA.forEach((x, i) => shareB.forEach((y, j) => (expected += x * y * cost(i, j))));
  return expected === 0 ? null : 1 - observed / expected;
};
