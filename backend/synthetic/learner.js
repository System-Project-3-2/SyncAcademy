// SPDX-License-Identifier: MIT
/**
 * A model of a student. docs/ANALYTICS.md explains it.
 *
 *   skill on a topic = general ability + strength on the topic + what practice added
 *   P(right answer)  = guess + (1 - guess - slip) * logistic(skill - difficulty)
 *
 * The values are assumptions, not measured from real students.
 */
export const LEARNER = Object.freeze({
  abilityDeviation: 0.8,
  strengthDeviation: 1,
  maxLearningRate: 0.06, // most skill that one answer or assignment adds
  guess: 0.25, // one of four options
  slip: 0.05, // wrong although the student knows it
  difficulty: Object.freeze({ easy: -0.8, medium: 0, hard: 0.8 }),
  assignmentNoise: 0.08,
});

const round4 = (value) => Number(value.toFixed(4));
export const logistic = (value) => 1 / (1 + Math.exp(-value));

export const createLearner = (random, topicIds) => ({
  ability: round4(random.normal(0, LEARNER.abilityDeviation)),
  learningRate: round4(random.between(0, LEARNER.maxLearningRate)),
  strengths: Object.fromEntries(
    topicIds.map((topicId) => [topicId, round4(random.normal(0, LEARNER.strengthDeviation))]),
  ),
});

export const chanceOfRightAnswer = (skill, difficulty) =>
  LEARNER.guess +
  (1 - LEARNER.guess - LEARNER.slip) * logistic(skill - LEARNER.difficulty[difficulty]);

/** The learner in one course. Every answer teaches a little. */
export const startCourse = (learner, topicIds) => {
  const start = Object.fromEntries(
    topicIds.map((topicId) => [topicId, learner.ability + learner.strengths[topicId]]),
  );
  const skills = { ...start };
  const practise = (topicId) => {
    skills[topicId] += learner.learningRate;
  };

  return {
    answer: (random, topicId, difficulty) => {
      const isCorrect = random.next() < chanceOfRightAnswer(skills[topicId], difficulty);
      practise(topicId);
      return isCorrect;
    },
    /** The share of an assignment's marks. There is nothing to guess. */
    submitAssignment: (random, topicId) => {
      const share = logistic(skills[topicId]) + random.normal(0, LEARNER.assignmentNoise);
      practise(topicId);
      return Number(Math.max(0, Math.min(1, share)).toFixed(2));
    },
    /** The ground truth that an analysis should recover. */
    truth: () =>
      topicIds.map((topicId) => ({
        topicId,
        strength: learner.strengths[topicId],
        skillAtStart: round4(start[topicId]),
        skillAtEnd: round4(skills[topicId]),
      })),
  };
};
