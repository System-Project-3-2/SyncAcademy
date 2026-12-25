// SPDX-License-Identifier: MIT
/** An expected problem whose message is safe and useful to show to the user. */
export class UserFacingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "UserFacingError";
    this.status = status;
  }
}

/** Send an error to the client. Only expected problems keep their own status. */
export const sendError = (res, error) =>
  res
    .status(error instanceof UserFacingError ? error.status : 500)
    .json({ message: error.message });

/** True when the local model server can't be reached at all. */
export const isAiOffline = (error) =>
  error?.cause?.code === "ECONNREFUSED" || /ECONNREFUSED|fetch failed/i.test(error?.message || "");

export const isAiTimeout = (error) => /timed out/i.test(error?.message || "");
