import Material from "../models/materialModel.js";
import Enrollment from "../models/enrollmentModel.js";
import extractPdfText from "../utils/pdfParser.js";
import extractDocText from "../utils/docParser.js";
import extractPptx from "../utils/pptxParser.js";
import uploadToCloudinary from "../utils/cloudinaryUpload.js";
import deletefromCloudinary from "../utils/cloudinaryDelete.js";

import MaterialChunk from "../models/materialChunkModel.js";
import { chunkText } from "../utils/chunkText.js";
import { embedText } from "../services/embeddingServices.js";
import { clearChunkCache } from "../services/adaptiveRetriever.js";

import cloudinary from "../config/cloudinary.js";
import Course from "../models/courseModel.js";
import TopicTaxonomy from "../models/topicTaxonomyModel.js";
import { notifyEnrolledStudents } from "../utils/notificationHelper.js";
import { normalizeTopicTags, toTopicSlug } from "../utils/topicTagValidation.js";

import fs from "fs";
import path from "path";

const parseTopicTagsInput = (raw, userId) => {
  if (!raw) return [];
  let parsed = raw;

  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Compatibility: allow comma/newline separated topic strings.
      parsed = raw
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }

  // Compatibility: allow single object payload shape.
  if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
    parsed = [parsed];
  }

  const normalized = normalizeTopicTags(parsed);
  return normalized.map((tag) => ({
    ...tag,
    taggedBy: tag.taggedBy || userId,
    taggedAt: tag.taggedAt || new Date(),
  }));
};

const parseJsonArray = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      // Backward-compatible fallback: allow single string payloads.
      const pieces = raw
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
      return pieces.length ? pieces : [];
    }
  }
  return [];
};

const buildTopicTagsFromSelection = async ({ req, courseNo, userId }) => {
  const selectedTopicIds = parseJsonArray(req.body.selectedTopicIds)
    .map((value) => {
      if (typeof value === "object" && value) {
        return toTopicSlug(value.topicId || value.slug || value.name || value.topic);
      }
      return toTopicSlug(value);
    })
    .filter(Boolean);

  const newTopicsInput = parseJsonArray(req.body.newTopics);
  if (!selectedTopicIds.length && !newTopicsInput.length) return [];

  const courseIdFromBody = String(req.body.courseId || "").trim();
  let course = null;
  if (courseIdFromBody) {
    course = await Course.findById(courseIdFromBody).select("_id courseNo").lean();
  }

  if (!course) {
    const normalizedCourseNo = String(courseNo || "").trim();
    if (normalizedCourseNo) {
      // Case-insensitive lookup so topic tagging still works when teachers type courseNo manually.
      course = await Course.findOne({
        courseNo: { $regex: `^${normalizedCourseNo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      })
        .select("_id courseNo")
        .lean();
    }
  }

  // Even if course mapping is missing, keep topic tags on material.
  // Course lookup is only required for taxonomy upsert.

  const newTopicSlugs = [];
  for (const item of newTopicsInput) {
    if (!item) continue;
    const topicName = typeof item === "string" ? item : item.topicName || item.name;
    const unitName = typeof item === "object" && item.unitName ? String(item.unitName).trim() : "Custom Topics";
    const unitId = typeof item === "object" && item.unitId ? toTopicSlug(item.unitId) : "custom-topics";
    const slug = toTopicSlug(topicName);
    if (!slug) continue;

    if (course?._id) {
      await TopicTaxonomy.findOneAndUpdate(
        { course: course._id, topicId: slug, subtopicId: "" },
        {
          course: course._id,
          unitId,
          unitName,
          topicId: slug,
          topicName: String(topicName || "").trim() || slug,
          slug,
          subtopicId: "",
          subtopicName: "",
          description: "",
          status: "active",
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    }

    newTopicSlugs.push(slug);
  }

  const selected = [...new Set([...selectedTopicIds, ...newTopicSlugs])];
  return selected.map((topicId) => ({
    topicId,
    subtopicId: "",
    confidence: 0.9,
    source: "manual",
    taggedBy: userId,
    taggedAt: new Date(),
  }));
};

// Upload material (Teacher/Admin only)
export const uploadMaterial = async (req, res) => {
  try {
    const { title, courseTitle, courseNo, type } = req.body;
    const file = req.file;

    if (!req.file) {
      return res.status(400).json({ message: "File missing" });
    }

    let textContent = "";
    const ext = path.extname(file.originalname).toLowerCase();

    if (ext === ".pdf") {
      textContent = await extractPdfText(file.path);
    } else if (ext === ".docx") {
      textContent = await extractDocText(file.path);
    } else if (ext === ".pptx") {
      textContent = await extractPptx(file.path);
    } else {
      return res.status(400).json({ message: "Unsupported file type" });
    }

    // Embed before saving anything, so a failure can't leave an unsearchable material
    const embeddedChunks = [];
    for (const chunk of chunkText(textContent, 600)) {
      embeddedChunks.push({ chunkText: chunk, embedding: await embedText(chunk) });
    }

    const fileUrl = await uploadToCloudinary(file.path, {
      originalName: file.originalname,
      mimeType: file.mimetype,
    });

    const explicitTopicTags = parseTopicTagsInput(req.body.topicTags, req.user._id);
    const selectedOrCreatedTopicTags = await buildTopicTagsFromSelection({
      req,
      courseNo,
      userId: req.user._id,
    });

    const material = {
      title: title || "",
      courseTitle,
      courseNo,
      type,
      fileUrl,
      originalFileName: file.originalname,
      textContent,
      topicTags: normalizeTopicTags([...explicitTopicTags, ...selectedOrCreatedTopicTags]),
      uploadedBy: req.user._id,
    };

    const newMaterial = await Material.create(material);
    await MaterialChunk.insertMany(
      embeddedChunks.map((chunk) => ({ materialId: newMaterial._id, ...chunk }))
    );
    clearChunkCache();

    res.status(201).json(newMaterial);

    // Non-blocking: notify enrolled students
    try {
      const course = await Course.findOne({ courseNo }).lean();
      if (course) {
        notifyEnrolledStudents({
          courseId: course._id,
          type: "material_upload",
          title: "New Material Uploaded",
          message: `New material "${title || file.originalname}" has been uploaded in ${courseTitle}.Please check it out!`,
          link: `/materials`,
          sendEmailFlag: true,
        });
      }
    } catch (_) { /* best effort */ }
  } catch (error) {
    if (req.file) fs.rmSync(req.file.path, { force: true }); // remove the temp upload
    res.status(500).json({ message: error.message });
  }
};

// Get all materials with pagination (Admin/Student - all, Teacher - own only)
export const getAllMaterials = async (req, res) => {
  try {
    const { role, _id } = req.user;
    const { page, limit, sort = "-createdAt", search, type, courseNo } = req.query;

    // Build filter
    const filter = {};
    if (role === "teacher") {
      filter.uploadedBy = _id;
    }

    // Students only see materials from enrolled courses
    if (role === "student") {
      const enrollments = await Enrollment.find({
        student: _id,
        status: "active",
      }).populate("course", "courseNo");
      const enrolledCourseNos = enrollments
        .filter((e) => e.course)
        .map((e) => e.course.courseNo);
      filter.courseNo = { $in: enrolledCourseNos };
    }
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { courseTitle: { $regex: search, $options: "i" } },
        { courseNo: { $regex: search, $options: "i" } },
        { type: { $regex: search, $options: "i" } },
      ];
    }
    if (type) filter.type = type;
    if (courseNo) filter.courseNo = courseNo;

    // If no pagination params, return all (backward compatible)
    if (!page && !limit) {
      const materials = await Material.find(filter)
        .populate("uploadedBy", "name email")
        .select("-textContent")
        .sort(sort);
      return res.status(200).json(materials);
    }

    // Paginated response
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 20;
    const skip = (pageNum - 1) * limitNum;
    const total = await Material.countDocuments(filter);

    const materials = await Material.find(filter)
      .populate("uploadedBy", "name email")
      .select("-textContent")
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    res.status(200).json({
      data: materials,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get single material by ID
export const getMaterialById = async (req, res) => {
  try {
    const { id } = req.params;
    const { role, _id } = req.user;

    const material = await Material.findById(id)
      .populate("uploadedBy", "name email");

    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    // Teachers can only access their own materials
    if (role === "teacher" && material.uploadedBy._id.toString() !== _id.toString()) {
      return res.status(403).json({ message: "Access denied. You can only view your own materials." });
    }

    res.status(200).json(material);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Update material (Admin - any, Teacher - own only)
export const updateMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, courseTitle, courseNo, type } = req.body;
    const { role, _id } = req.user;

    const material = await Material.findById(id);

    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    // Teachers can only update their own materials
    if (role === "teacher" && material.uploadedBy.toString() !== _id.toString()) {
      return res.status(403).json({ message: "Access denied. You can only update your own materials." });
    }

    // Update only provided fields
    if (title !== undefined) material.title = title;
    if (courseTitle) material.courseTitle = courseTitle;
    if (courseNo) material.courseNo = courseNo;
    if (type) material.type = type;
    if (req.body.topicTags !== undefined) {
      material.topicTags = parseTopicTagsInput(req.body.topicTags, req.user._id);
    }

    const updatedMaterial = await material.save();
    clearChunkCache();

    res.status(200).json(updatedMaterial);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Delete material (Admin - any, Teacher - own only)
export const deleteMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const { role, _id } = req.user;

    const material = await Material.findById(id);

    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    // Teachers can only delete their own materials
    if (role === "teacher" && material.uploadedBy.toString() !== _id.toString()) {
      return res.status(403).json({ message: "Access denied. You can only delete your own materials." });
    }

    // Delete from database first, then attempt Cloudinary cleanup
    await Material.findByIdAndDelete(id);
    await MaterialChunk.deleteMany({ materialId: id });
    clearChunkCache();

    // Attempt Cloudinary deletion but don't fail the request if it errors
    try {
      await deletefromCloudinary(material.fileUrl);
    } catch (cloudErr) {
      console.error("Cloudinary delete failed (non-blocking):", cloudErr.message);
    }

    res.status(200).json({ message: "Material deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Get a signed URL for a material file (helps when Cloudinary raw PDFs return 401)
export const getMaterialSignedUrl = async (req, res) => {
  try {
    const { id } = req.params;
    const { role, _id } = req.user;

    const material = await Material.findById(id).populate("uploadedBy", "name email");
    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    // Teachers can only access their own materials
    if (role === "teacher" && material.uploadedBy?._id?.toString() !== _id.toString()) {
      return res.status(403).json({ message: "Access denied. You can only view your own materials." });
    }

    const fileUrl = material.fileUrl;
    if (!fileUrl) {
      return res.status(400).json({ message: "File URL not available for this material." });
    }

    const parseCloudinaryUrl = (urlString) => {
      const url = new URL(urlString);
      const segments = url.pathname.split("/").filter(Boolean);
      // Expected: /<resource_type>/<delivery_type>/<...transforms>/v123/<public_id>.<format>
      const resourceType = segments[0];
      const deliveryType = segments[1];

      // Find version segment (v123...)
      const versionIndex = segments.findIndex((s) => /^v\d+$/.test(s));
      if (versionIndex === -1) {
        throw new Error("Invalid Cloudinary URL format (missing version)");
      }

      const publicIdParts = segments.slice(versionIndex + 1);
      if (!publicIdParts.length) {
        throw new Error("Invalid Cloudinary URL format (missing public id)");
      }

      // Cloudinary raw resources sometimes have public_id that includes dots (e.g. "file.pdf").
      // We keep BOTH variants: with extension and without extension.
      const last = publicIdParts[publicIdParts.length - 1];
      const dotIndex = last.lastIndexOf(".");
      const format = dotIndex !== -1 ? last.slice(dotIndex + 1) : undefined;
      const publicIdWithExt = publicIdParts.join("/");
      const publicIdNoExt =
        dotIndex !== -1
          ? [...publicIdParts.slice(0, -1), last.slice(0, dotIndex)].join("/")
          : publicIdWithExt;

      return {
        resourceType,
        deliveryType,
        version: segments[versionIndex],
        publicId: publicIdNoExt,
        publicIdWithExt,
        format,
      };
    };

    const parsed = parseCloudinaryUrl(fileUrl);

    // If the asset is already an image-PDF (/image/upload/...) it's typically public and works.
    // The common breakage case is PDFs uploaded under /raw/upload/... returning 401.
    // We use Cloudinary Admin API to discover the actual delivery type, then create a signed URL.
    const candidateTypes = [parsed.deliveryType, "authenticated", "private", "upload"].filter(
      (v, i, a) => v && a.indexOf(v) === i
    );

    const candidatePublicIds = [parsed.publicId, parsed.publicIdWithExt].filter(
      (v, i, a) => v && a.indexOf(v) === i
    );

    let resource;
    let resolvedType;
    let resolvedPublicId;

    for (const t of candidateTypes) {
      for (const publicId of candidatePublicIds) {
        try {
          // api.resource supports { resource_type, type }
          // If the type/public_id is wrong, Cloudinary throws a not-found error.
          resource = await cloudinary.api.resource(publicId, {
            resource_type: parsed.resourceType,
            type: t,
          });
          resolvedType = t;
          resolvedPublicId = publicId;
          break;
        } catch (e) {
          // keep trying
        }
      }
      if (resource) break;
    }

    // If we can't resolve via Admin API, fall back to the stored URL.
    if (!resource || !resolvedType || !resolvedPublicId) {
      return res.status(200).json({ url: fileUrl, signed: false });
    }

    const accessMode = resource.access_mode;
    const shouldSign = resolvedType !== "upload" || accessMode === "authenticated" || accessMode === "private";

    if (!shouldSign && resource.secure_url) {
      return res.status(200).json({ url: resource.secure_url, signed: false });
    }

    const expiresAt = Math.floor(Date.now() / 1000) + 10 * 60; // 10 minutes

    // If Cloudinary marks it as authenticated/private, the delivery type must match.
    const deliveryTypeForUrl =
      accessMode === "authenticated" ? "authenticated" : accessMode === "private" ? "private" : resolvedType;

    // Prefer the canonical public_id Cloudinary returns.
    const publicIdForUrl = resource.public_id || resolvedPublicId;

    const signedUrl = cloudinary.url(publicIdForUrl, {
      secure: true,
      sign_url: true,
      expires_at: expiresAt,
      resource_type: parsed.resourceType,
      type: deliveryTypeForUrl,
      // Only set format if Cloudinary URL parsing inferred one and the public_id doesn't already contain it.
      format: parsed.format,
      version: resource.version,
    });

    return res.status(200).json({ url: signedUrl, signed: true, expiresAt });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
