const env = require("../config/env");
const express = require("express");
const { requireAdmin } = require("../middleware/auth");
const { createRateLimiter, issueCsrfToken, requireCsrf } = require("../middleware/security");
const asyncHandler = require("../lib/async-handler");
const {
  cleanupUploadedAssets,
  formatUploadError,
  isCloudinaryConfigured,
  upload,
} = require("../lib/cloudinary");
const {
  validateAdminDashboardQuery,
  validateAdminProfileQuery,
  validateObjectIdParam,
  validatePasswordUpdateInput,
  validateUsernameUpdateInput,
  validateVideoInput,
} = require("../lib/validators");
const { verifyPassword } = require("../lib/security");
const sessionService = require("../services/sessionService");
const userService = require("../services/userService");
const videoService = require("../services/videoService");

const router = express.Router();

const adminLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  maxRequests: 40,
  message: "Too many admin requests. Please wait and try again.",
});

const settingsLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Too many settings updates. Wait a few minutes before trying again.",
});

const publishUpload = upload.fields([
  { name: "videoFile", maxCount: 1 },
  { name: "posterFile", maxCount: 1 },
]);

router.get(
  "/",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const queryState = validateAdminDashboardQuery(req.query);

    return renderAdminDashboard(req, res, {
      publishSuccess: queryState.created
          ? "Video published successfully."
          : queryState.deleted
            ? "Video removed successfully."
            : "",
    });
  })
);

router.get(
  "/profile",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const queryState = validateAdminProfileQuery(req.query);

    return renderProfilePage(req, res, {
      profileSuccess: queryState.usernameUpdated
          ? "Username updated successfully."
          : queryState.passwordUpdated
            ? "Password updated successfully."
            : "",
    });
  })
);

router.post(
  "/videos",
  requireAdmin,
  adminLimiter,
  publishUpload,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const validation = validateVideoInput(req.body, req.files, {
      cloudinaryConfigured: isCloudinaryConfigured(),
      maxUploadMb: env.maxUploadMb,
    });

    if (!validation.valid) {
      await cleanupUploadedAssets(req.files);
      return renderAdminDashboard(req, res, {
        statusCode: 422,
        publishErrors: validation.errors,
        publishValues: validation.fields,
      });
    }

    try {
      await videoService.createVideo({
        value: validation.value,
        files: req.files,
        user: req.user,
      });
    } catch (error) {
      await cleanupUploadedAssets(req.files);
      return renderAdminDashboard(req, res, {
        statusCode: 400,
        publishErrors: [formatUploadError(error)],
        publishValues: validation.fields,
      });
    }

    res.redirect("/admin?created=1");
  })
);

router.post(
  "/videos/:id/delete",
  requireAdmin,
  adminLimiter,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const idValidation = validateObjectIdParam(req.params.id);
    if (!idValidation.valid) {
      return res.status(404).render("error", {
        pageTitle: "Video Not Found",
        statusCode: 404,
        message: "The video you requested does not exist anymore.",
      });
    }

    await videoService.deleteVideo(idValidation.value);
    res.redirect("/admin?deleted=1");
  })
);

router.post(
  "/profile/username",
  requireAdmin,
  settingsLimiter,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const validation = validateUsernameUpdateInput(req.body);

    if (!validation.valid) {
      return renderProfilePage(req, res, {
        statusCode: 422,
        profileErrors: validation.errors,
        profileValues: validation.fields,
      });
    }

    if (!verifyPassword(validation.value.currentPassword, req.user.passwordSalt, req.user.passwordHash)) {
      return renderProfilePage(req, res, {
        statusCode: 401,
        profileErrors: ["Current password is incorrect."],
        profileValues: validation.fields,
      });
    }

    if (validation.value.nextUsername === req.user.username) {
      return renderProfilePage(req, res, {
        statusCode: 422,
        profileErrors: ["Enter a different username if you want to update it."],
        profileValues: validation.fields,
      });
    }

    const existingUser = await userService.findByUsername(validation.value.nextUsername);
    if (existingUser && String(existingUser._id) !== String(req.user._id)) {
      return renderProfilePage(req, res, {
        statusCode: 409,
        profileErrors: ["That username is already in use."],
        profileValues: validation.fields,
      });
    }

    try {
      await userService.updateUsername(req.user._id, validation.value.nextUsername);
    } catch (error) {
      const message =
        error?.code === 11000
          ? "That username is already in use."
          : "Username update failed. Try again.";

      return renderProfilePage(req, res, {
        statusCode: error?.code === 11000 ? 409 : 400,
        profileErrors: [message],
        profileValues: validation.fields,
      });
    }

    res.redirect("/admin/profile?username_updated=1");
  })
);

router.post(
  "/profile/password",
  requireAdmin,
  settingsLimiter,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const validation = validatePasswordUpdateInput(req.body);

    if (!validation.valid) {
      return renderProfilePage(req, res, {
        statusCode: 422,
        credentialErrors: validation.errors,
      });
    }

    if (!verifyPassword(validation.value.currentPassword, req.user.passwordSalt, req.user.passwordHash)) {
      return renderProfilePage(req, res, {
        statusCode: 401,
        credentialErrors: ["Current password is incorrect."],
      });
    }

    try {
      await userService.updatePassword(req.user._id, validation.value.nextPassword);
    } catch (_error) {
      return renderProfilePage(req, res, {
        statusCode: 400,
        credentialErrors: ["Password update failed. Try again."],
      });
    }

    await sessionService.destroySessionsForUser(req.user._id);
    await sessionService.createAuthenticatedSession(req, req.user);
    res.redirect("/admin/profile?password_updated=1");
  })
);

router.use((error, req, res, _next) => {
  Promise.resolve()
    .then(async () => {
      const validation = validateVideoInput(req.body || {}, req.files || req.file, {
        cloudinaryConfigured: isCloudinaryConfigured(),
        maxUploadMb: env.maxUploadMb,
      });
      await cleanupUploadedAssets(req.files || req.file);
      return renderAdminDashboard(req, res, {
        statusCode: 400,
        publishErrors: [formatUploadError(error)],
        publishValues: validation.fields,
      });
    })
    .catch(() => {
      res.status(400).render("error", {
        pageTitle: "Upload Failed",
        statusCode: 400,
        message: error.message || "Upload failed.",
      });
    });
});

async function renderAdminDashboard(req, res, options = {}) {
  const { videos, categories } = await videoService.getCatalog();

  const payload = {
    pageTitle: "Admin",
    videos,
    categories: categories.filter((category) => category.slug !== "all"),
    publishErrors: options.publishErrors || [],
    publishValues: options.publishValues || {},
    publishSuccess: options.publishSuccess || "",
    stats: {
      totalVideos: videos.length,
      totalCategories: categories.filter((category) => category.slug !== "all").length,
      cloudinaryEnabled: isCloudinaryConfigured(),
    },
    csrfToken: issueCsrfToken(req, res),
    cloudinaryEnabled: isCloudinaryConfigured(),
  };

  return res.status(options.statusCode || 200).render("admin", payload);
}

async function renderProfilePage(req, res, options = {}) {
  const refreshedUser = await userService.findById(req.user._id);

  return res.status(options.statusCode || 200).render("admin-profile", {
    pageTitle: "Admin Profile",
    profileUser: refreshedUser,
    profileErrors: options.profileErrors || [],
    credentialErrors: options.credentialErrors || [],
    profileSuccess: options.profileSuccess || "",
    profileValues: {
      username:
        typeof options.profileValues?.username === "string"
          ? options.profileValues.username
          : refreshedUser.username,
    },
    csrfToken: issueCsrfToken(req, res),
  });
}

module.exports = router;
