import path from "path";
import uploadToCloudinary from "./cloudinaryUpload.js";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp"]);

/**
 * Upload multer files to Cloudinary and return them as attachment records.
 * @param {Array} files - Files from multer (req.files)
 * @returns {Promise<Array<{fileName: string, fileUrl: string, fileType: "image"|"document"}>>}
 */
const uploadAttachments = async (files = []) => {
  const attachments = [];
  for (const file of files) {
    const extension = path.extname(file.originalname).toLowerCase();
    attachments.push({
      fileName: file.originalname,
      fileUrl: await uploadToCloudinary(file.path),
      fileType: IMAGE_EXTENSIONS.has(extension) ? "image" : "document",
    });
  }
  return attachments;
};

export default uploadAttachments;
