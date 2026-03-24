const path = require("path");
const express = require("express");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const hpp = require("hpp");
const mongoose = require("mongoose");
const env = require("./config/env");
const { ensureAppReady } = require("./bootstrap");
const { sessionMiddleware } = require("./config/session");
const { attachCurrentUser } = require("./middleware/auth");
const {
  createRateLimiter,
  requestLogger,
  securityHeaders,
} = require("./middleware/security");
const authRoutes = require("./routes/auth");
const webRoutes = require("./routes/web");
const adminRoutes = require("./routes/admin");

const app = express();
const appLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: env.isProduction ? 450 : 2000,
  message: "Too many requests were sent from this connection. Please wait and try again.",
  skip: (req) => req.path === "/healthz" || req.path === "/readyz",
});

app.disable("x-powered-by");
app.set("trust proxy", env.trustProxyHops);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(securityHeaders());
app.use(requestLogger());
app.use(sessionMiddleware);
app.use(cookieParser());
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(mongoSanitize());
app.use(hpp());
app.use(
  express.static(path.join(env.rootDir, "public"), {
    maxAge: env.isProduction ? "1d" : 0,
    etag: true,
  })
);
app.use(
  "/vendor/vercel/analytics",
  express.static(path.join(env.rootDir, "node_modules", "@vercel", "analytics", "dist"), {
    maxAge: env.isProduction ? "1d" : 0,
    etag: true,
  })
);
app.use(
  "/vendor/vercel/speed-insights",
  express.static(
    path.join(env.rootDir, "node_modules", "@vercel", "speed-insights", "dist"),
    {
      maxAge: env.isProduction ? "1d" : 0,
      etag: true,
    }
  )
);
app.get("/healthz", (_req, res) => {
  res.status(200).json({ status: "ok" });
});
app.get("/readyz", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "degraded",
    database: ready ? "connected" : "disconnected",
  });
});
app.use(appLimiter);
app.use((req, res, next) => {
  ensureAppReady()
    .then(() => next())
    .catch(next);
});
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  next();
});
app.use(attachCurrentUser);

app.use((req, res, next) => {
  res.locals.currentPath = req.path;
  res.locals.appName = env.appName;
  res.locals.cloudinaryEnabled = env.cloudinaryConfigured;
  res.locals.vercelObservabilityEnabled = env.isProduction;
  next();
});

app.use(authRoutes);
app.use(webRoutes);
app.use("/admin", adminRoutes);

app.use((req, res) => {
  if (!req.user) {
    return res.redirect("/login");
  }

  res.status(404).render("error", {
    pageTitle: "Page Not Found",
    statusCode: 404,
    message: "The page you requested could not be found.",
  });
});

app.use((error, _req, res, next) => {
  if (error?.code === "EBADCSRFTOKEN") {
    return res.status(403).render("error", {
      pageTitle: "Invalid Request",
      statusCode: 403,
      message: "The request could not be verified. Refresh the page and try again.",
    });
  }

  if (error?.type === "entity.too.large" || error?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).render("error", {
      pageTitle: "Payload Too Large",
      statusCode: 413,
      message: "The uploaded content is too large for this server configuration.",
    });
  }

  return next(error);
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).render("error", {
    pageTitle: "Server Error",
    statusCode: 500,
    message: "Something went wrong while processing your request.",
  });
});

module.exports = app;
