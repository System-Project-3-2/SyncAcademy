// SPDX-License-Identifier: MIT
import { toast } from 'react-hot-toast';

/** Tell the teacher which questions of a published quiz have no topic. */
export const warnAboutMissingTopics = (result) => {
  const missing = result?.validationWarning?.missingQuestionIndexes || [];
  if (!missing.length) return;
  toast(
    `No topic for question ${missing.map((index) => index + 1).join(', ')}. Edit the quiz to add one, or answers won't count for recommendations.`,
    { icon: '🏷️', duration: 8000 }
  );
};
