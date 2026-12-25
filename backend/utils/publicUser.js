// SPDX-License-Identifier: MIT
/** The only user fields that are ever sent to that user's own client. */
export const toPublicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  pendingEmail: user.pendingEmail || "",
  role: user.role,
  idNumber: user.idNumber || "",
  avatar: user.avatar,
  contribution: user.contribution || 0,
  isVerified: user.isVerified,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});
