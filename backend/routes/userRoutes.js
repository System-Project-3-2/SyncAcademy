// SPDX-License-Identifier: MIT
/**
 * User Routes
 * Routes for user profile operations
 */
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import {
  getProfile,
  updateProfile,
  verifyEmailChange,
  changePassword,
  uploadAvatar,
} from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
import { accountLimiter } from "../middleware/securityMiddleware.js";

// Avatar upload middleware (accepts image files)
const uploadDir = "./uploads";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const avatarStorage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `avatar-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const avatarFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp"].includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error("Only image files (JPG, PNG, GIF, WEBP) are allowed"));
  }
};

const avatarUpload = multer({
  storage: avatarStorage,
  fileFilter: avatarFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

const router = express.Router();

// All routes require authentication
router.use(protect);

// Get current user profile
router.get("/profile", getProfile);

// Update current user profile
router.put("/profile", accountLimiter, updateProfile);

// Confirm a changed email with the code sent to it
router.post("/profile/verify-email", accountLimiter, verifyEmailChange);

// Change password
router.put("/change-password", accountLimiter, changePassword);

// Upload avatar
router.put("/avatar", avatarUpload.single("avatar"), uploadAvatar);

export default router;
