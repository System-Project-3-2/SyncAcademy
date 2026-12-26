// SPDX-License-Identifier: MIT
import backend from "../backend/eslint.config.js";

export default [
  { ignores: ["labelling/tasks/"] },
  ...backend,
  {
    files: ["labelling/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { window: "readonly", document: "readonly", localStorage: "readonly" },
    },
  },
];
