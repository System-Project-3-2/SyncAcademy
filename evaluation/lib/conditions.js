// SPDX-License-Identifier: MIT
/** The tutor set-ups that are compared. `tutor` changes the application's settings. */
export const CONDITIONS = {
  gated: {
    label: "Materials only, relevance gate",
    tutor: { answerScope: "materials", selfEvaluation: true },
  },
  ungated: {
    label: "Materials only, no gate",
    tutor: { answerScope: "materials", relevanceGate: false },
  },
  open: { label: "Materials and general knowledge", tutor: { answerScope: "open" } },
  "no-retrieval": {
    label: "No retrieval",
    tutor: { answerScope: "open" },
    withoutMaterials: true,
  },
};

/** Not a separate run: `gated` answers that the self-evaluation rejects count as refusals. */
export const SELF_EVALUATED = { from: "gated", label: "Materials only, gate and self-evaluation" };
