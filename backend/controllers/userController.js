// SPDX-License-Identifier: MIT
/**
 * User Profile Controller
 * Handles user profile operations (get, update, change password, avatar)
 */
import User from "../models/userModel.js";
import bcrypt from "bcryptjs";
import { deleteFiles, saveFile } from "../utils/fileStorage.js";
import { codeSentMessage, sendEmail } from "../utils/sendEmail.js";
import { detectRoleFromEmail } from "../utils/detectRoleFromEmail.js";
import { findUserByEmail } from "../utils/findUserByEmail.js";
import { consumeOtp, issueOtp, OTP_PURPOSE, OTP_TTL_MINUTES } from "../utils/otp.js";
import { toPublicUser } from "../utils/publicUser.js";
import { isNonEmptyString, isValidEmail, normalizeEmail } from "../utils/validation.js";

/**
 * Get current user profile
 * @route GET /api/users/profile
 * @access Private
 */
export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json(toPublicUser(user));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Update user profile. A new email only takes effect once its code is entered.
 * @route PUT /api/users/profile
 * @access Private
 */
export const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const { name } = req.body;
    const newEmail = normalizeEmail(req.body.email);
    const isEmailChange = !!newEmail && newEmail !== user.email.toLowerCase();

    if (isEmailChange) {
      if (!isValidEmail(newEmail)) {
        return res.status(400).json({ message: "Please enter a valid email address" });
      }
      // The email domain decides the role at sign-up, so it can't switch type later
      if (detectRoleFromEmail(newEmail) !== user.role) {
        return res.status(400).json({
          message: `Please use an institutional email that belongs to a ${user.role}`,
        });
      }
      if (await findUserByEmail(newEmail)) {
        return res.status(400).json({ message: "Email already in use by another user" });
      }
    }

    if (isNonEmptyString(name)) user.name = name.trim();
    await user.save();

    if (isEmailChange) {
      // Issue first: within the waiting time an earlier code stays tied to its own address
      const code = await issueOtp(user._id, OTP_PURPOSE.CHANGE_EMAIL);
      if (!code) {
        return res
          .status(429)
          .json({ message: "Please wait a minute before asking for another code" });
      }
      user.pendingEmail = newEmail;
      await user.save();
      await sendEmail(
        newEmail,
        "Confirm your new email",
        `Your OTP to confirm this email address is: ${code}. It is valid for ${OTP_TTL_MINUTES} minutes. If you didn't request this, please ignore this email.`,
      );
    }

    res.status(200).json({
      message: isEmailChange
        ? codeSentMessage(`We sent a code to ${newEmail}. Enter it to finish changing your email.`)
        : "Profile updated successfully",
      emailVerificationRequired: isEmailChange,
      user: toPublicUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Confirm a new email with the code sent to it
 * @route POST /api/users/profile/verify-email
 * @access Private
 */
export const verifyEmailChange = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (
      !user?.pendingEmail ||
      !(await consumeOtp(user._id, OTP_PURPOSE.CHANGE_EMAIL, req.body.otp))
    ) {
      return res
        .status(400)
        .json({ message: "Invalid or expired code. Please request a new one." });
    }

    // Someone else may have registered it in the meantime
    if (await findUserByEmail(user.pendingEmail)) {
      return res.status(400).json({ message: "Email already in use by another user" });
    }

    user.email = user.pendingEmail;
    user.pendingEmail = "";
    await user.save();

    res.json({ message: "Email changed successfully", user: toPublicUser(user) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "Email already in use by another user" });
    }
    res.status(500).json({ message: error.message });
  }
};

/**
 * Change password
 * @route PUT /api/users/change-password
 * @access Private
 */
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Validate input
    if (!isNonEmptyString(currentPassword) || !isNonEmptyString(newPassword)) {
      return res.status(400).json({
        message: "Current password and new password are required",
      });
    }

    // Validate new password length
    if (newPassword.length < 6) {
      return res.status(400).json({
        message: "New password must be at least 6 characters long",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
      return res.status(400).json({
        message: "Current password is incorrect",
      });
    }

    // Check if new password is same as current
    const isSamePassword = await bcrypt.compare(newPassword, user.password);
    if (isSamePassword) {
      return res.status(400).json({
        message: "New password must be different from current password",
      });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    await user.save();

    res.status(200).json({
      message: "Password changed successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Upload/Update user avatar
 * @route PUT /api/users/avatar
 * @access Private
 */
export const uploadAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    const avatarUrl = await saveFile(req.file.path);

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const oldAvatar = user.avatar;
    user.avatar = avatarUrl;
    await user.save();
    await deleteFiles([oldAvatar]);

    res.status(200).json({
      message: "Avatar updated successfully",
      avatar: avatarUrl,
      user: toPublicUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
