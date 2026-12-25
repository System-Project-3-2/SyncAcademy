// SPDX-License-Identifier: MIT
const MAX_PAGE_SIZE = 200;

/** Make user text safe to use inside a regular expression. */
export const escapeRegex = (value) => String(value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Read page and limit from a query string, with sane bounds. */
export const parsePagination = (
  query = {},
  { limit: defaultLimit = 20, maxLimit = MAX_PAGE_SIZE } = {},
) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requested = Number.parseInt(query.limit, 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, requested));
  return { page, limit, skip: (page - 1) * limit };
};

/** Trim and lower-case an email. Anything that isn't text becomes "". */
export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

/**
 * Plain addresses only. Quotes, comments and brackets are legal but rare, and
 * mail libraries disagree on them, which can send a code to someone else.
 */
export const isValidEmail = (value) => /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value);

export const isNonEmptyString = (value) => typeof value === "string" && value.trim() !== "";
