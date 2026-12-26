// SPDX-License-Identifier: MIT
/**
 * Parameters of the mastery score and of recommendations. docs/ANALYTICS.md explains
 * them. Change MASTERY_VERSION with them, so stored scores show how they were made,
 * and run `npm run kt:recalculate` afterwards.
 */
export const MASTERY_VERSION = "weighted-average-v1";

export const MASTERY = Object.freeze({
  /** The score of a student we know nothing about. */
  priorMean: 0.5,
  /** How many answers the starting score counts as. */
  priorWeight: 2,
  /** A result counts half as much after this many newer quizzes or assignments. */
  halfLife: 10,
  /** One quiz counts as at most this many answers, so it can't decide a score alone. */
  maxPerAssessment: 3,
});

/** Topics with a lower mastery than this are weak. */
export const WEAK_BELOW = 0.5;

/**
 * From this many results in a course, recommendations go on with the student's lowest
 * topics after the weak ones. Earlier, the lowest topic says too little.
 */
export const LOWEST_TOPICS_AFTER = 4;

/** Topics and materials per topic that a list of recommendations draws on. */
export const RECOMMENDATION_TOPICS = 5;
export const RECOMMENDATIONS_PER_TOPIC = 3;
