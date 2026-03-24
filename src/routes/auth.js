const express = require("express");
const { requireGuest } = require("../middleware/auth");
const {
  clearCsrfCookie,
  createRateLimiter,
  issueCsrfToken,
  requireCsrf,
} = require("../middleware/security");
const asyncHandler = require("../lib/async-handler");
const { validateLoginInput } = require("../lib/validators");
const { verifyPassword } = require("../lib/security");
const sessionService = require("../services/sessionService");
const userService = require("../services/userService");

const router = express.Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 8,
  message: "Too many login attempts. Please wait a few minutes before trying again.",
  skipSuccessfulRequests: true,
});

router.post(
  "/login",
  requireGuest,
  loginLimiter,
  requireCsrf,
  asyncHandler(async (req, res) => {
    const validation = validateLoginInput(req.body);
    const nextUrl = validation.fields.next;

    if (!validation.valid) {
      return res.status(422).render("login", {
        pageTitle: "Login",
        errors: validation.errors,
        values: { username: validation.fields.username },
        nextUrl,
        csrfToken: issueCsrfToken(req, res),
        loggedOut: false,
      });
    }

    const user = await userService.findByUsername(validation.value.username);

    if (
      !user ||
      !verifyPassword(validation.value.password, user.passwordSalt, user.passwordHash)
    ) {
      return res.status(401).render("login", {
        pageTitle: "Login",
        errors: ["Invalid username or password."],
        values: { username: validation.fields.username },
        nextUrl,
        csrfToken: issueCsrfToken(req, res),
        loggedOut: false,
      });
    }

    await sessionService.createAuthenticatedSession(req, user);
    await userService.markLastLogin(user._id);
    res.redirect(nextUrl);
  })
);

router.post(
  "/logout",
  requireCsrf,
  asyncHandler(async (req, res) => {
    await sessionService.destroyAuthenticatedSession(req, res);
    clearCsrfCookie(res);
    res.redirect("/login?logged_out=1");
  })
);

module.exports = router;
