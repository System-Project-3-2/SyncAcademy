// SPDX-License-Identifier: MIT
/**
 * Saves uploaded files on Cloudinary or on the server's own disk.
 *
 * A local file is stored in the database as "local://<random name>.pdf". Nobody can
 * open that address. When a record is sent to a user who may read it, the address is
 * replaced by a signed link that works for a limited time (see signFileFields), so
 * file access follows the access checks of the record it belongs to.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import uploadToCloudinary from "./cloudinaryUpload.js";
import deleteFromCloudinary from "./cloudinaryDelete.js";

const LOCAL_PREFIX = "local://";
const FILE_NAME = /^[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$/;
const BACKEND_ROOT = fileURLToPath(new URL("..", import.meta.url));
const ROUTE = "/api/files";

export const CLOUDINARY_VARIABLES = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
];

/** "cloudinary" or "local". Without a choice, Cloudinary is used when it has any settings. */
export const storageProvider = (env = process.env) =>
  env.STORAGE_PROVIDER?.trim().toLowerCase() ||
  (CLOUDINARY_VARIABLES.some((name) => env[name]) ? "cloudinary" : "local");

const storageFolder = () => path.resolve(BACKEND_ROOT, process.env.LOCAL_STORAGE_DIR || "storage");

export const isLocalFile = (url) => typeof url === "string" && url.startsWith(LOCAL_PREFIX);

/** Path on disk of a stored file, or null if the name isn't one we created. */
export const localFilePath = (name) =>
  FILE_NAME.test(name) ? path.join(storageFolder(), name) : null;

/**
 * Store a file and remove the temporary copy.
 * @param {string} tempPath
 * @returns {Promise<string>} The address to save in the database
 */
export const saveFile = async (tempPath) => {
  if (storageProvider() === "cloudinary") return uploadToCloudinary(tempPath);

  try {
    const name = `${crypto.randomUUID()}${path.extname(tempPath).toLowerCase()}`;
    await fs.mkdir(storageFolder(), { recursive: true });
    // Copied, not renamed: the storage folder can be on another disk or volume
    await fs.copyFile(tempPath, localFilePath(name));
    return LOCAL_PREFIX + name;
  } finally {
    await fs.rm(tempPath, { force: true });
  }
};

/** Delete a stored file, wherever it was saved. */
export const deleteFile = async (url) => {
  if (!isLocalFile(url)) return deleteFromCloudinary(url);
  const filePath = localFilePath(url.slice(LOCAL_PREFIX.length));
  if (filePath) await fs.rm(filePath, { force: true });
};

/** Delete several files. Returns how many could not be deleted. */
export const deleteFiles = async (urls) => {
  const unique = [...new Set(urls.filter(Boolean))];
  const results = await Promise.allSettled(unique.map(deleteFile));
  return results.filter(({ status }) => status === "rejected").length;
};

/** The files attached to a notice, discussion or reply, and to the replies below it. */
export const attachmentUrls = ({ attachments = [], replies = [] }) => [
  ...attachments.map(({ fileUrl }) => fileUrl),
  ...replies.flatMap(attachmentUrls),
];

// ── Signed links ─────────────────────────────────────────────────────────────

const DEFAULT_LIFETIME = 60 * 60;
// Links made within the same five minutes are identical, so browsers can cache images
const ROUNDING = 5 * 60;

const signature = (name, expiresAt) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`file:${name}:${expiresAt}`)
    .digest("hex");

const publicApiUrl = () =>
  (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`).replace(
    /\/+$/,
    "",
  );

/** A temporary link to a local file. Only call this for a user who may read the file. */
export const signLocalFile = (url) => {
  const name = url.slice(LOCAL_PREFIX.length);
  const lifetime = Number(process.env.FILE_LINK_LIFETIME_SECONDS) || DEFAULT_LIFETIME;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = Math.ceil(now / ROUNDING) * ROUNDING + lifetime;
  // The name stays last, so code that looks at the file extension keeps working
  return {
    url: `${publicApiUrl()}${ROUTE}/${expiresAt}/${signature(name, expiresAt)}/${name}`,
    expiresAt,
  };
};

export const isValidFileLink = ({ name, expiresAt, signature: given }) => {
  if (!FILE_NAME.test(name) || !/^\d{1,12}$/.test(expiresAt)) return false;
  if (Number(expiresAt) * 1000 < Date.now()) return false;
  const expected = Buffer.from(signature(name, expiresAt));
  const actual = Buffer.from(String(given));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

/** Turn a signed link that a client sends back into the address in the database. */
const toStoredUrl = (url) => {
  const name =
    typeof url === "string" && url.match(/\/api\/files\/\d+\/[0-9a-f]+\/([^/?#]+)$/)?.[1];
  return name && FILE_NAME.test(name) ? LOCAL_PREFIX + name : url;
};

/** Read a form's list of files to remove: one address, several, or a JSON array. */
export const parseRemovedFiles = (input) => {
  const isJsonList = typeof input === "string" && input.trim().startsWith("[");
  return [isJsonList ? JSON.parse(input) : input].flat().map(toStoredUrl);
};

// Only fields the server fills in itself. If text written by a user were signed too,
// anyone who had once seen a file's name could get new links to it forever.
const FILE_FIELDS = new Set(["fileUrl", "evaluatedFileUrl", "resultSheetUrl", "avatar"]);

/** JSON replacer that signs local file addresses in every API response. */
export const signFileFields = (key, value) =>
  FILE_FIELDS.has(key) && isLocalFile(value) ? signLocalFile(value).url : value;
