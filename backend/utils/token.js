// SPDX-License-Identifier: MIT
import jwt from "jsonwebtoken";

const ALGORITHM = "HS256";

export const signToken = (user) =>
  jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: process.env.JWT_EXPIRES_IN || "1h",
  });

export const verifyToken = (token) =>
  jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITHM] });
