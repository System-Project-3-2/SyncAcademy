// SPDX-License-Identifier: MIT
import User from "../models/userModel.js";
import { verifyToken } from "../utils/token.js";

export const protect = async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Not authorized" });
  }

  let userId;
  try {
    userId = verifyToken(token).id;
  } catch {
    return res.status(401).json({ message: "Token invalid" });
  }

  try {
    req.user = await User.findById(userId).select("-password");
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
  if (!req.user) {
    return res.status(401).json({ message: "User not found" });
  }
  next();
};
