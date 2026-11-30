const { realpath, stat } = require("fs/promises");
const path = require("path");
const Course = require("../models/Course");
const Module = require("../models/Module");
const Resource = require("../models/Resource");
const { assertLearnerModuleAccessible } = require("../services/courseModuleProgressionService");
const {
  getUploadDirectory,
  getUploadedResourcePath,
} = require("../utils/resourceFiles");

const notFound = (res) =>
  res.status(404).json({
    status: 404,
    message: "Uploaded resource file not found",
  });

const isInsideDirectory = (directory, targetPath) => {
  const relativePath = path.relative(directory, targetPath);
  return (
    relativePath &&
    relativePath !== ".." &&
    !relativePath.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativePath)
  );
};

const getResourceFile = async (req, res, next) => {
  try {
    const module = await Module.findById(req.params.moduleId);
    if (!module) {
      return res.status(404).json({ status: 404, message: "Module not found" });
    }

    const resource = await Resource.findOne({
      _id: req.params.resourceId,
      module: module._id,
    });
    if (!resource) {
      return res.status(404).json({ status: 404, message: "Resource not found" });
    }

    if (req.user.role === "learner") {
      await assertLearnerModuleAccessible(module, req.user.id);
    } else if (req.user.role === "trainer") {
      const course = await Course.findById(module.course);
      if (!course) {
        return res.status(404).json({ status: 404, message: "Course not found" });
      }
      if (!course.trainer || course.trainer.toString() !== req.user.id) {
        return res.status(403).json({ status: 403, message: "Forbidden" });
      }
    }

    const storedPath = getUploadedResourcePath(resource.url);
    if (!storedPath) return notFound(res);

    let uploadRoot;
    let filePath;
    let fileStats;
    try {
      uploadRoot = await realpath(getUploadDirectory());
      filePath = await realpath(storedPath);
      fileStats = await stat(filePath);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") {
        return notFound(res);
      }
      throw error;
    }

    if (!isInsideDirectory(uploadRoot, filePath) || !fileStats.isFile()) {
      return notFound(res);
    }

    const extension = path.extname(filePath).toLowerCase();
    const contentTypes = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".pdf": "application/pdf",
      ".png": "image/png",
    };
    const typeMatches =
      (resource.type === "document" && extension === ".pdf") ||
      (resource.type === "image" &&
        [".jpg", ".jpeg", ".png"].includes(extension));
    if (!typeMatches || !contentTypes[extension]) return notFound(res);

    const fileName = (resource.originalName || path.basename(filePath))
      .replace(/[\\/]/g, "_")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 120);

    res.set({
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${fileName || `resource${extension}`}"`,
      "Content-Type": contentTypes[extension],
      "X-Content-Type-Options": "nosniff",
    });
    return res.sendFile(filePath, (error) => {
      if (!error || res.headersSent) return;
      if (error.code === "ENOENT" || error.code === "ENOTDIR") {
        return notFound(res);
      }

      const streamError = new Error("Unable to stream uploaded resource");
      streamError.statusCode = 500;
      streamError.cause = error;
      return next(streamError);
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getResourceFile };
