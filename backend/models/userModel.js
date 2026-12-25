// SPDX-License-Identifier: MIT
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ["teacher", "student", "admin"],
      default: "student",
    },
    idNumber: {
      type: String,
      unique: true,
      sparse: true,
      validate: {
        validator: function (v) {
          return !v || /^\d{7}$/.test(v);
        },
        message: "ID number must be exactly 7 digits",
      },
    },
    avatar: { type: String, default: "" },
    contribution: { type: Number, default: 0 },
    isVerified: { type: Boolean, default: false },
    // New address waiting to be confirmed; `email` stays in use until then
    pendingEmail: { type: String, default: "" },
    // One-time code (see utils/otp.js). Never loaded unless asked for.
    otp: { type: String, select: false },
    otpExpiry: { type: Date, select: false },
    otpPurpose: { type: String, select: false },
    otpAttempts: { type: Number, select: false },
    otpSentAt: { type: Date, select: false },
  },
  { timestamps: true },
);

const User = mongoose.model("User", userSchema);

export default User;
