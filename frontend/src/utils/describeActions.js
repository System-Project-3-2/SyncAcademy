// SPDX-License-Identifier: MIT
/** The results that changed a mastery score most, with the points they added or took. */
export const describeActions = (actions = [], limit = 2) =>
  actions
    .slice(0, limit)
    .map(({ action, contribution }) => {
      const points = Number(contribution || 0) * 100;
      return `${action} (${points > 0 ? '+' : ''}${points.toFixed(0)} points)`;
    })
    .join(' | ') || 'Nothing yet';
