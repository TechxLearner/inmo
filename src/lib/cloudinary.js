const path = require("path");
const multer = require("multer");
const { v2: cloudinary } = require("cloudinary");
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const env = require("../config/env");
const { validateCsrfRequest } = require("../middleware/security");
const { randomToken } = require("./security");
const { slugify } = require("./video");

const allowedMimeTypes = new Set([
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "video/mpeg",
]);

const allowedImageMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

if (env.cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

function createStorage() {
  if (!env.cloudinaryConfigured) {
    return multer.memoryStorage();
  }

  return new CloudinaryStorage({
    cloudinary,
    params: async (_req, file) => {
      const extension = path.extname(file.originalname).toLowerCase();
      const stem = slugify(path.basename(file.originalname, extension)).slice(0, 40) || "reel";
      const isPoster = file.fieldname === "posterFile";

      return {
        folder: isPoster ? `${env.cloudinaryFolder}/posters` : env.cloudinaryFolder,
        resource_type: isPoster ? "image" : "video",
        public_id: `${Date.now()}-${randomToken(4)}-${stem}`,
      };
    },
  });
}

const upload = multer({
  storage: createStorage(),
  limits: {
    fileSize: env.maxUploadMb * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!validateCsrfRequest(_req)) {
      return callback(new Error("The upload request could not be verified. Refresh the page and try again."));
    }

    if (file.fieldname === "posterFile") {
      if (!allowedImageMimeTypes.has(file.mimetype)) {
        return callback(new Error("Poster upload must be JPG, PNG, WebP, or AVIF."));
      }

      return callback(null, true);
    }

    if (file.fieldname !== "videoFile") {
      return callback(new Error("Unexpected upload field."));
    }

    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(new Error("Only video files are allowed for upload."));
    }

    callback(null, true);
  },
});

function isCloudinaryConfigured() {
  return env.cloudinaryConfigured;
}

function buildCloudinaryPoster(publicId) {
  if (!env.cloudinaryConfigured || !publicId) {
    return "";
  }

  return cloudinary.url(publicId, {
    resource_type: "video",
    format: "jpg",
    secure: true,
    transformation: [{ width: 720, height: 1280, crop: "fill", gravity: "auto" }],
  });
}

async function deleteCloudinaryAsset(publicId, resourceType = "video") {
  if (!env.cloudinaryConfigured || !publicId) {
    return;
  }

  await cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    invalidate: true,
  });
}

function normalizeFiles(files) {
  if (!files) {
    return [];
  }

  if (Array.isArray(files)) {
    return files.filter(Boolean);
  }

  if (files.filename) {
    return [files];
  }

  return Object.values(files)
    .flat()
    .filter(Boolean);
}

async function cleanupUploadedAssets(files) {
  const flattened = normalizeFiles(files);

  await Promise.all(
    flattened.map((file) =>
      deleteCloudinaryAsset(file.filename, file.fieldname === "posterFile" ? "image" : "video").catch(
        () => {}
      )
    )
  );
}

function formatUploadError(error) {
  if (!env.cloudinaryConfigured) {
    return "Cloudinary is not configured. Add the Cloudinary environment variables and try again.";
  }

  const message = String(error?.message || "");

  if (message.toLowerCase().includes("api key") || message.toLowerCase().includes("cloud")) {
    return "Cloudinary upload failed. Check the Cloudinary environment variables.";
  }

  return message || "Video upload failed.";
}

module.exports = {
  buildCloudinaryPoster,
  cleanupUploadedAssets,
  deleteCloudinaryAsset,
  formatUploadError,
  isCloudinaryConfigured,
  upload,
};
