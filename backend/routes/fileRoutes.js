// SPDX-License-Identifier: MIT
/**
 * Serves files kept in local storage. There is no login check here, because browsers
 * open these links in images, previews and new tabs. The signature is the permission.
 */
import express from "express";
import path from "node:path";
import { allowedOrigins } from "../middleware/securityMiddleware.js";
import { isValidFileLink, localFilePath } from "../utils/fileStorage.js";

const router = express.Router();

// Safe to show in the browser. Anything else is downloaded.
const INLINE = new Set([".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp"]);

router.get("/:expiresAt/:signature/:name", (req, res) => {
  const { name, expiresAt } = req.params;
  if (!isValidFileLink(req.params)) {
    return res.status(403).json({
      message: "This file link is invalid or has expired. Reload the page to get a new one.",
    });
  }

  // The website runs on another origin, and shows files in images and frames
  res.set({
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Content-Security-Policy": `default-src 'self'; frame-ancestors 'self' ${allowedOrigins().join(" ")}`,
    "Cache-Control": `private, max-age=${Math.max(0, Number(expiresAt) - Math.floor(Date.now() / 1000))}`,
  });
  res.removeHeader("X-Frame-Options");
  if (!INLINE.has(path.extname(name))) res.attachment(name);

  // "allow" because the storage folder itself may sit under a folder like .data
  res.sendFile(localFilePath(name), { dotfiles: "allow", cacheControl: false }, (error) => {
    if (!error || res.headersSent) return;
    if (error.code === "ENOENT") return res.status(404).json({ message: "File not found" });
    console.error("[Files] Could not send file:", error.message);
    res.status(500).json({ message: error.message });
  });
});

export default router;
