// SPDX-License-Identifier: MIT
import crypto from "crypto";
import User from "../models/userModel.js";

export const OTP_PURPOSE = {
  VERIFY_EMAIL: "verify_email",
  RESET_PASSWORD: "reset_password",
  CHANGE_EMAIL: "change_email",
};

export const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

const CLEARED = { otp: 1, otpExpiry: 1, otpPurpose: 1, otpAttempts: 1, otpSentAt: 1 };

// Only a keyed hash is stored, so a database leak doesn't expose usable codes.
// The user and purpose are part of it, so a code can't be reused elsewhere.
const hashOtp = (userId, purpose, code) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${userId}:${purpose}:${code}`)
    .digest("hex");

/**
 * Create a code for one purpose, replacing any earlier code.
 * @returns {Promise<string|null>} The code, or null if one was sent moments ago.
 */
export const issueOtp = async (userId, purpose) => {
  const code = crypto.randomInt(100000, 1000000).toString();
  const now = new Date();

  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { otpSentAt: null },
        { otpSentAt: { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) } },
        { otpPurpose: { $ne: purpose } },
      ],
    },
    {
      $set: {
        otp: hashOtp(userId, purpose, code),
        otpExpiry: new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000),
        otpPurpose: purpose,
        otpAttempts: 0,
        otpSentAt: now,
      },
    },
  );

  return updated ? code : null;
};

/**
 * Check a code and use it up. Each guess is counted before it is compared,
 * so parallel requests can't get extra guesses.
 */
export const consumeOtp = async (userId, purpose, code) => {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return false;

  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      otpPurpose: purpose,
      otpExpiry: { $gt: new Date() },
      otpAttempts: { $lt: MAX_ATTEMPTS },
    },
    { $inc: { otpAttempts: 1 } },
    { returnDocument: "after" },
  ).select("+otp");
  if (!user?.otp) return false;

  const expected = Buffer.from(user.otp);
  const actual = Buffer.from(hashOtp(userId, purpose, code));
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return false;

  const cleared = await User.updateOne({ _id: userId, otp: user.otp }, { $unset: CLEARED });
  return cleared.modifiedCount === 1;
};
