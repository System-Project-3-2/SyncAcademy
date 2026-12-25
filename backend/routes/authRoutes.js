// SPDX-License-Identifier: MIT
import express from "express";
import {
  registerUser,
  loginUser,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
} from "../controllers/authController.js";
import {
  authIpLimiter,
  loginLimiter,
  otpCheckLimiter,
  otpSendLimiter,
} from "../middleware/securityMiddleware.js";

const authRouter = express.Router();

authRouter.use(authIpLimiter);

// Authentication routes
authRouter.post("/register", otpSendLimiter, registerUser);
authRouter.post("/login", loginLimiter, loginUser);
authRouter.post("/verify-otp", otpCheckLimiter, verifyOtp);
authRouter.post("/resend-otp", otpSendLimiter, resendOtp);

// Password reset routes
authRouter.post("/forgot-password", otpSendLimiter, forgotPassword);
authRouter.post("/reset-password", otpCheckLimiter, resetPassword);

export default authRouter;
