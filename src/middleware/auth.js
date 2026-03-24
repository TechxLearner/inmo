const userService = require("../services/userService");
const { destroyAuthenticatedSession } = require("../services/sessionService");

async function attachCurrentUser(req, res, next) {
  try {
    const sessionUserId = req.session?.userId;

    if (!sessionUserId) {
      req.user = null;
      res.locals.currentUser = null;
      return next();
    }

    const user = await userService.findById(sessionUserId);
    if (!user) {
      await destroyAuthenticatedSession(req, res).catch(() => {});
      req.user = null;
      res.locals.currentUser = null;
      return next();
    }

    req.user = user;
    res.locals.currentUser = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) {
    const nextUrl = req.originalUrl && req.originalUrl !== "/" ? req.originalUrl : "/app";
    return res.redirect(`/login?next=${encodeURIComponent(nextUrl)}`);
  }

  next();
}

function requireGuest(req, res, next) {
  if (req.user) {
    return res.redirect("/app");
  }

  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.redirect("/login?next=/admin");
  }

  if (req.user.role !== "admin") {
    return res.status(403).render("error", {
      pageTitle: "Forbidden",
      statusCode: 403,
      message: "This page is available to administrators only.",
    });
  }

  next();
}

module.exports = {
  attachCurrentUser,
  requireAdmin,
  requireAuth,
  requireGuest,
};
