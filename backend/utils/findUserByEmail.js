// SPDX-License-Identifier: MIT
import User from "../models/userModel.js";

/** Find a user by email. Falls back to ignoring case, because older accounts kept the case they typed. */
export const findUserByEmail = async (email) => {
  if (typeof email !== "string" || !email.trim()) return null;
  const typed = email.trim();
  return (
    (await User.findOne({ email: typed })) ||
    User.findOne({ email: typed }).collation({ locale: "en", strength: 2 })
  );
};
