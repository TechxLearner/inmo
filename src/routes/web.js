const express = require("express");
const { requireAuth, requireGuest } = require("../middleware/auth");
const { issueCsrfToken, noCache } = require("../middleware/security");
const asyncHandler = require("../lib/async-handler");
const {
  validateCatalogQuery,
  validateLoginPageQuery,
  validateObjectIdParam,
} = require("../lib/validators");
const videoService = require("../services/videoService");

const router = express.Router();

router.get("/", (req, res) => {
  if (req.user) {
    return res.redirect("/app");
  }

  return res.redirect("/login");
});

router.get("/login", noCache(), requireGuest, (req, res) => {
  const { nextUrl, loggedOut } = validateLoginPageQuery(req.query);

  res.render("login", {
    pageTitle: "Login",
    errors: [],
    values: {},
    nextUrl,
    csrfToken: issueCsrfToken(req, res),
    loggedOut,
  });
});

router.get(
  "/app",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { category: activeCategory, search } = validateCatalogQuery(req.query);
    const { videos, categories } = await videoService.getCatalog({
      category: activeCategory,
      search,
    });

    res.render("app", {
      pageTitle: "Discover",
      videos,
      categories,
      activeCategory,
      search,
      csrfToken: issueCsrfToken(req, res),
    });
  })
);

router.get(
  "/watch/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const idValidation = validateObjectIdParam(req.params.id);
    if (!idValidation.valid) {
      return res.status(404).render("error", {
        pageTitle: "Video Not Found",
        statusCode: 404,
        message: "The video you requested does not exist anymore.",
      });
    }

    const video = await videoService.findVideoById(idValidation.value);

    if (!video) {
      return res.status(404).render("error", {
        pageTitle: "Video Not Found",
        statusCode: 404,
        message: "The video you requested does not exist anymore.",
      });
    }

    const relatedVideos = await videoService.getRelatedVideos(video);

    res.render("watch", {
      pageTitle: video.title,
      video,
      relatedVideos,
      csrfToken: issueCsrfToken(req, res),
    });
  })
);

router.get(
  "/poster/:id.svg",
  requireAuth,
  asyncHandler(async (req, res) => {
    const idValidation = validateObjectIdParam(req.params.id);
    if (!idValidation.valid) {
      return res.status(404).type("image/svg+xml").send("");
    }

    const video = await videoService.findVideoById(idValidation.value);

    if (!video) {
      return res.status(404).type("image/svg+xml").send("");
    }

    const title = escapeSvg(video.title);
    const category = escapeSvg(video.categoryLabel);
    const speaker = escapeSvg(video.speaker || "INMO");

    const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 720 1280">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#833ab4" />
        <stop offset="52%" stop-color="#fd1d1d" />
        <stop offset="100%" stop-color="#fcb045" />
      </linearGradient>
    </defs>
    <rect width="720" height="1280" fill="#0a0a0a" />
    <rect x="28" y="28" width="664" height="1224" rx="40" fill="url(#bg)" opacity="0.92" />
    <rect x="56" y="56" width="608" height="1168" rx="34" fill="#111111" opacity="0.62" />
    <text x="78" y="126" fill="#f5f5f5" font-family="Avenir Next, Segoe UI, sans-serif" font-size="30" letter-spacing="6">INMO</text>
    <text x="78" y="1010" fill="#ffffff" font-family="Avenir Next, Segoe UI, sans-serif" font-size="64" font-weight="700">${title}</text>
    <text x="78" y="1070" fill="#f3f3f3" font-family="Avenir Next, Segoe UI, sans-serif" font-size="28">${category}</text>
    <text x="78" y="1120" fill="#cfcfcf" font-family="Avenir Next, Segoe UI, sans-serif" font-size="24">${speaker}</text>
    <circle cx="600" cy="132" r="46" fill="#ffffff" opacity="0.18" />
    <polygon points="590,108 590,156 632,132" fill="#ffffff" />
  </svg>
  `;

    res.type("image/svg+xml");
    res.send(svg);
  })
);

function escapeSvg(input) {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

module.exports = router;
