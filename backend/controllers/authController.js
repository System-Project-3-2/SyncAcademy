// SPDX-License-Identifier: MIT
import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import { codeSentMessage, sendEmail } from "../utils/sendEmail.js";
import { detectRoleFromEmail } from "../utils/detectRoleFromEmail.js";
import { findUserByEmail } from "../utils/findUserByEmail.js";
import { consumeOtp, issueOtp, OTP_PURPOSE, OTP_TTL_MINUTES } from "../utils/otp.js";
import { toPublicUser } from "../utils/publicUser.js";
import { signToken } from "../utils/token.js";
import { isNonEmptyString, isValidEmail, normalizeEmail } from "../utils/validation.js";

const MIN_PASSWORD_LENGTH = 6;
const INVALID_CODE = "Invalid or expired code. Please request a new one.";

// Compared against when no account exists, so response time doesn't reveal that
const DUMMY_HASH = bcrypt.hashSync("no-such-account", 10);

const sendVerificationCode = async (user) => {
  const code = await issueOtp(user._id, OTP_PURPOSE.VERIFY_EMAIL);
  if (!code) return;
  await sendEmail(
    user.email,
    "Verify your email",
    `Your OTP for email verification is: ${code}. It is valid for ${OTP_TTL_MINUTES} minutes from now.`,
  );
};

export const registerUser = async (req, res) => {
  try {
    const { password, idNumber } = req.body;
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body.email);

    if (!name || !isValidEmail(email)) {
      return res.status(400).json({ message: "A name and a valid email are required" });
    }
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      });
    }

    const role = detectRoleFromEmail(email);
    if (!role) {
      return res.status(400).json({ message: "Invalid email domain" });
    }

    if (await findUserByEmail(email)) {
      return res.status(400).json({ message: "User already exists" });
    }

    if (typeof idNumber !== "string" || !/^\d{7}$/.test(idNumber)) {
      return res.status(400).json({ message: "ID number must be exactly 7 digits" });
    }
    if (await User.exists({ idNumber })) {
      return res.status(400).json({ message: "This ID number is already in use" });
    }

    const user = await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 10),
      role,
      idNumber,
    });
    await sendVerificationCode(user);

    res.status(201).json({ message: codeSentMessage("OTP sent to your KUET email") });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "This email or ID number is already in use" });
    }
    res.status(500).json({ message: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!isNonEmptyString(email) || !isNonEmptyString(password)) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await findUserByEmail(email);
    const isMatch = await bcrypt.compare(password, user?.password || DUMMY_HASH);
    if (!user || !isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        code: "EMAIL_NOT_VERIFIED",
        message: "Email not verified. Enter the code we sent you, or request a new one.",
      });
    }

    res.status(200).json({ token: signToken(user), user: toPublicUser(user) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Confirm a new account with the emailed code
 * @route POST /api/auth/verify-otp
 * @access Public
 */
export const verifyOtp = async (req, res) => {
  try {
    const user = await findUserByEmail(req.body.email);
    if (
      !user ||
      user.isVerified ||
      !(await consumeOtp(user._id, OTP_PURPOSE.VERIFY_EMAIL, req.body.otp))
    ) {
      return res.status(400).json({ message: INVALID_CODE });
    }

    user.isVerified = true;
    await user.save();

    res.json({
      message: "Email verified successfully",
      token: signToken(user),
      role: user.role,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Send a new account verification code
 * @route POST /api/auth/resend-otp
 * @access Public
 */
export const resendOtp = async (req, res) => {
  try {
    const user = await findUserByEmail(req.body.email);
    if (user && !user.isVerified) await sendVerificationCode(user);

    // Same answer either way, so this can't be used to look up accounts
    res.json({
      message: codeSentMessage(
        "If this account needs verification, a code has been sent. Wait a minute before asking again.",
      ),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Forgot Password - Send OTP for password reset
 * @route POST /api/auth/forgot-password
 * @access Public
 */
export const forgotPassword = async (req, res) => {
  try {
    if (!isNonEmptyString(req.body.email)) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await findUserByEmail(req.body.email);
    const code = user && (await issueOtp(user._id, OTP_PURPOSE.RESET_PASSWORD));
    if (code) {
      await sendEmail(
        user.email,
        "Password Reset OTP",
        `Your OTP for password reset is: ${code}. It is valid for ${OTP_TTL_MINUTES} minutes. If you didn't request this, please ignore this email.`,
      );
    }

    res.status(200).json({
      message: codeSentMessage("If an account exists for this email, a reset code has been sent."),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Reset Password - Reset password using OTP
 * @route POST /api/auth/reset-password
 * @access Public
 */
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!isNonEmptyString(email) || !isNonEmptyString(otp) || !isNonEmptyString(newPassword)) {
      return res.status(400).json({ message: "Email, OTP, and new password are required" });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      });
    }

    const user = await findUserByEmail(email);
    if (!user || !(await consumeOtp(user._id, OTP_PURPOSE.RESET_PASSWORD, otp))) {
      return res.status(400).json({ message: INVALID_CODE });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.isVerified = true; // the emailed code proves they own the address
    await user.save();

    res.status(200).json({
      message: "Password reset successful. You can now login with your new password",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
