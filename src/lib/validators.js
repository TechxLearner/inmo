const Joi = require("joi");
const mongoSanitize = require("express-mongo-sanitize");
const { detectVideoSource, normalizeCategory } = require("./video");

const usernamePattern = /^[a-z0-9._-]{3,24}$/;
const categoryPattern = /^[a-z0-9][a-z0-9 .&'_-]{0,59}$/i;
const objectIdPattern = /^[a-f0-9]{24}$/i;
const allowedVideoMimeTypes = [
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "video/mpeg",
];
const allowedImageMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
];

const redirectPathSchema = Joi.string()
  .trim()
  .max(2048)
  .custom((value, helpers) => {
    if (!value) {
      return "/app";
    }

    if (!value.startsWith("/") || value.startsWith("//")) {
      return helpers.error("any.invalid");
    }

    return value;
  })
  .default("/app")
  .messages({
    "any.invalid": "Invalid redirect target.",
  });

const httpUrlSchema = Joi.string()
  .trim()
  .uri({
    scheme: ["http", "https"],
  })
  .messages({
    "string.uri": "Enter a valid HTTP or HTTPS URL.",
  });

const statusFlagSchema = Joi.string().valid("0", "1").default("0");

const fileMetadataSchema = Joi.object({
  originalname: Joi.string().trim().max(255).required(),
  mimetype: Joi.string().required(),
  size: Joi.number().integer().min(1).required(),
  path: Joi.string().allow("").optional(),
  filename: Joi.string().allow("").optional(),
  fieldname: Joi.string().trim().max(32).optional(),
}).unknown(true);

const loginSchema = Joi.object({
  username: Joi.string()
    .trim()
    .lowercase()
    .pattern(usernamePattern)
    .required()
    .messages({
      "string.empty": "Enter a valid username.",
      "string.pattern.base": "Enter a valid username.",
      "any.required": "Enter a valid username.",
    }),
  password: Joi.string().min(6).max(128).required().messages({
    "string.empty": "Enter a valid password.",
      "string.min": "Enter a valid password.",
      "any.required": "Enter a valid password.",
    }),
  next: redirectPathSchema,
}).unknown(true);

const videoSchema = Joi.object({
  title: Joi.string().trim().min(3).max(140).required().messages({
    "string.empty": "Title must be at least 3 characters.",
    "string.min": "Title must be at least 3 characters.",
    "any.required": "Title must be at least 3 characters.",
  }),
  description: Joi.string().trim().min(12).max(4000).required().messages({
    "string.empty": "Description must be at least 12 characters.",
    "string.min": "Description must be at least 12 characters.",
    "any.required": "Description must be at least 12 characters.",
  }),
  speaker: Joi.string().trim().allow("").max(80).default(""),
  category: Joi.string()
    .trim()
    .allow("")
    .pattern(categoryPattern)
    .max(60)
    .default("")
    .messages({
      "string.pattern.base": "Category can include letters, numbers, spaces, dot, apostrophe, ampersand, underscore, or hyphen.",
    }),
  newCategory: Joi.string()
    .trim()
    .allow("")
    .pattern(categoryPattern)
    .max(60)
    .default("")
    .messages({
      "string.pattern.base": "Category can include letters, numbers, spaces, dot, apostrophe, ampersand, underscore, or hyphen.",
    }),
  sourceMode: Joi.string().valid("upload", "link").required().messages({
    "any.only": "Choose a valid video source.",
    "any.required": "Choose a valid video source.",
  }),
  videoLink: Joi.alternatives()
    .try(httpUrlSchema.max(1000), Joi.string().trim().allow("").max(1000))
    .default(""),
  posterUrl: Joi.alternatives()
    .try(httpUrlSchema.max(1000), Joi.string().trim().allow("").max(1000))
    .default(""),
}).unknown(true);

const usernameUpdateSchema = Joi.object({
  username: Joi.string()
    .trim()
    .lowercase()
    .pattern(usernamePattern)
    .required()
    .messages({
      "string.pattern.base":
        "Username must be 3 to 24 characters using letters, numbers, dot, underscore, or hyphen.",
      "string.empty":
        "Username must be 3 to 24 characters using letters, numbers, dot, underscore, or hyphen.",
      "any.required":
        "Username must be 3 to 24 characters using letters, numbers, dot, underscore, or hyphen.",
    }),
  currentPassword: Joi.string().min(6).max(128).required().messages({
    "string.empty": "Enter your current password to change the username.",
    "string.min": "Enter your current password to change the username.",
    "any.required": "Enter your current password to change the username.",
  }),
}).unknown(true);

const passwordUpdateSchema = Joi.object({
  currentPassword: Joi.string().min(6).max(128).required().messages({
    "string.empty": "Enter your current password.",
    "string.min": "Enter your current password.",
    "any.required": "Enter your current password.",
  }),
  nextPassword: Joi.string()
    .min(10)
    .max(128)
    .pattern(/[A-Z]/, "uppercase letter")
    .pattern(/[a-z]/, "lowercase letter")
    .pattern(/[0-9]/, "number")
    .required()
    .messages({
      "string.empty": "New password must be at least 10 characters.",
      "string.min": "New password must be at least 10 characters.",
      "string.pattern.name":
        "New password must include uppercase, lowercase, and a number.",
      "any.required": "New password must be at least 10 characters.",
    }),
  confirmPassword: Joi.string().required().valid(Joi.ref("nextPassword")).messages({
    "any.only": "Password confirmation does not match.",
    "string.empty": "Password confirmation does not match.",
    "any.required": "Password confirmation does not match.",
  }),
}).unknown(true);

const loginPageQuerySchema = Joi.object({
  next: redirectPathSchema,
  logged_out: statusFlagSchema,
}).unknown(true);

const catalogQuerySchema = Joi.object({
  category: Joi.string().trim().lowercase().pattern(/^[a-z0-9-]+$/).default("all"),
  q: Joi.string().trim().allow("").max(80).default(""),
}).unknown(true);

const adminDashboardQuerySchema = Joi.object({
  created: statusFlagSchema,
  deleted: statusFlagSchema,
}).unknown(true);

const adminProfileQuerySchema = Joi.object({
  username_updated: statusFlagSchema,
  password_updated: statusFlagSchema,
}).unknown(true);

const objectIdParamSchema = Joi.string()
  .trim()
  .pattern(objectIdPattern)
  .required()
  .messages({
    "string.pattern.base": "Invalid resource identifier.",
    "any.required": "Invalid resource identifier.",
  });

function sanitizeInput(input = {}) {
  const payload = {};

  for (const [key, value] of Object.entries(input || {})) {
    payload[key] = Array.isArray(value) ? value.map((entry) => String(entry)) : value;
  }

  mongoSanitize.sanitize(payload);
  return payload;
}

function formatErrors(error) {
  if (!error?.details?.length) {
    return [];
  }

  return [...new Set(error.details.map((detail) => detail.message))];
}

function validateSchema(schema, input) {
  const payload = sanitizeInput(input);
  const result = schema.validate(payload, {
    abortEarly: false,
    convert: true,
    stripUnknown: true,
  });

  return {
    payload,
    result,
  };
}

function normalizeRedirectPath(input) {
  const { error, value } = redirectPathSchema.validate(String(input || ""), {
    convert: true,
  });

  if (error) {
    return "/app";
  }

  return value || "/app";
}

function validateLoginInput(input) {
  const { result } = validateSchema(loginSchema, input);

  return {
    valid: !result.error,
    errors: formatErrors(result.error),
    value: result.value,
    fields: {
      username: result.value?.username || "",
      next: normalizeRedirectPath(result.value?.next),
    },
  };
}

function validateVideoInput(body, files, options = {}) {
  const { result } = validateSchema(videoSchema, body);
  const errors = formatErrors(result.error);
  const value = result.value || {};
  const categoryInput = String(value.newCategory || value.category || "").trim();
  const videoFile = files?.videoFile?.[0] || null;
  const posterFile = files?.posterFile?.[0] || null;

  const videoFileValidation = videoFile
    ? fileMetadataSchema.keys({
        fieldname: Joi.string().valid("videoFile").required(),
        mimetype: Joi.string()
          .valid(...allowedVideoMimeTypes)
          .required()
          .messages({
            "any.only": "Only video files are allowed for upload.",
          }),
        size: Joi.number()
          .integer()
          .min(1)
          .max((options.maxUploadMb || 80) * 1024 * 1024)
          .required(),
      }).validate(videoFile, { abortEarly: false })
    : null;

  const posterFileValidation = posterFile
    ? fileMetadataSchema.keys({
        fieldname: Joi.string().valid("posterFile").required(),
        mimetype: Joi.string()
          .valid(...allowedImageMimeTypes)
          .required()
          .messages({
            "any.only": "Poster upload must be JPG, PNG, WebP, or AVIF.",
          }),
        size: Joi.number()
          .integer()
          .min(1)
          .max((options.maxUploadMb || 80) * 1024 * 1024)
          .required(),
      }).validate(posterFile, { abortEarly: false })
    : null;

  errors.push(...formatErrors(videoFileValidation?.error));
  errors.push(...formatErrors(posterFileValidation?.error));

  if (!categoryInput) {
    errors.push("Choose or create a category.");
  }

  let source = null;

  if (value.sourceMode === "upload" && !videoFile) {
    errors.push("Upload a video file.");
  }

  if (value.sourceMode === "upload" && !options.cloudinaryConfigured) {
    errors.push("Cloudinary is not configured yet. Add the Cloudinary environment variables.");
  }

  if (
    value.sourceMode === "upload" &&
    videoFile &&
    options.cloudinaryConfigured &&
    (!videoFile.path || !videoFile.filename)
  ) {
    errors.push("Cloudinary upload did not complete successfully.");
  }

  if (posterFile && options.cloudinaryConfigured && (!posterFile.path || !posterFile.filename)) {
    errors.push("Poster upload did not complete successfully.");
  }

  if (posterFile && !options.cloudinaryConfigured) {
    errors.push("Cloudinary is required for poster uploads.");
  }

  if (value.sourceMode === "link") {
    source = detectVideoSource(value.videoLink);
    if (!source) {
      errors.push("Paste a valid HTTPS video or YouTube link.");
    }
  }

  if (value.posterUrl) {
    try {
      const parsed = new URL(value.posterUrl);
      if (!/^https?:$/i.test(parsed.protocol)) {
        throw new Error("Invalid protocol");
      }
    } catch (_error) {
      errors.push("Poster URL must be a valid HTTP or HTTPS URL.");
    }
  }

  return {
    valid: errors.length === 0,
    errors: [...new Set(errors)],
    value: {
      title: value.title,
      description: value.description,
      speaker: value.speaker,
      category: normalizeCategory(categoryInput),
      sourceMode: value.sourceMode,
      source,
      posterUrl: value.posterUrl,
    },
    fields: {
      title: value.title || "",
      description: value.description || "",
      speaker: value.speaker || "",
      category: value.category || "",
      newCategory: value.newCategory || "",
      sourceMode: value.sourceMode || "upload",
      videoLink: value.videoLink || "",
      posterUrl: value.posterUrl || "",
    },
  };
}

function validateUsernameUpdateInput(body) {
  const { result } = validateSchema(usernameUpdateSchema, body);

  return {
    valid: !result.error,
    errors: formatErrors(result.error),
    value: {
      nextUsername: result.value?.username,
      currentPassword: result.value?.currentPassword,
    },
    fields: {
      username: result.value?.username || "",
    },
  };
}

function validatePasswordUpdateInput(body) {
  const { result } = validateSchema(passwordUpdateSchema, body);
  const errors = formatErrors(result.error);

  if (
    result.value?.currentPassword &&
    result.value?.nextPassword &&
    result.value.currentPassword === result.value.nextPassword
  ) {
    errors.push("New password must be different from the current password.");
  }

  return {
    valid: errors.length === 0,
    errors: [...new Set(errors)],
    value: {
      currentPassword: result.value?.currentPassword,
      nextPassword: result.value?.nextPassword,
      confirmPassword: result.value?.confirmPassword,
    },
  };
}

function validateCatalogQuery(query) {
  const { result } = validateSchema(catalogQuerySchema, query);

  if (result.error) {
    return {
      category: "all",
      search: "",
    };
  }

  return {
    category: result.value.category,
    search: result.value.q,
  };
}

function validateLoginPageQuery(query) {
  const { result } = validateSchema(loginPageQuerySchema, query);
  const value = result.value || {};

  return {
    nextUrl: normalizeRedirectPath(value.next),
    loggedOut: value.logged_out === "1",
  };
}

function validateAdminDashboardQuery(query) {
  const { result } = validateSchema(adminDashboardQuerySchema, query);
  const value = result.value || {};

  return {
    created: value.created === "1",
    deleted: value.deleted === "1",
  };
}

function validateAdminProfileQuery(query) {
  const { result } = validateSchema(adminProfileQuerySchema, query);
  const value = result.value || {};

  return {
    usernameUpdated: value.username_updated === "1",
    passwordUpdated: value.password_updated === "1",
  };
}

function validateObjectIdParam(value) {
  const { error, value: sanitizedValue } = objectIdParamSchema.validate(String(value || ""), {
    abortEarly: false,
    convert: true,
  });

  return {
    valid: !error,
    errors: formatErrors(error),
    value: sanitizedValue,
  };
}

module.exports = {
  validateAdminDashboardQuery,
  validateAdminProfileQuery,
  validateCatalogQuery,
  validateLoginInput,
  validateLoginPageQuery,
  validateObjectIdParam,
  validatePasswordUpdateInput,
  validateVideoInput,
  validateUsernameUpdateInput,
};
