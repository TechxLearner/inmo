const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const { doubleCsrf } = require("csrf-csrf");
const env = require("../config/env");
const { sessionTtlMs } = require("../config/session");
const { randomToken } = require("../lib/security");

const csrfCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: env.isProduction,
  path: "/",
  maxAge: sessionTtlMs,
};

const {
  generateCsrfToken,
  validateRequest,
} = doubleCsrf({
  getSecret: () => env.sessionSecret,
  getSessionIdentifier: (req) => req.session?.csrfBinding || req.sessionID || "",
  cookieName: env.csrfCookieName,
  cookieOptions: csrfCookieOptions,
  getCsrfTokenFromRequest: (req) =>
    String(req.body?._csrf || req.get("x-csrf-token") || req.get("csrf-token") || ""),
  errorConfig: {
    statusCode: 403,
    message: "The request could not be verified. Refresh the page and try again.",
    code: "EBADCSRFTOKEN",
  },
});

function requestLogger() {
  return morgan(env.logFormat, {
    skip: (req) => req.path === "/healthz" || req.path === "/readyz",
  });
}

function securityHeaders() {
  return (_req, res, next) => {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "media-src 'self' https:",
      "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
      "connect-src 'self' https:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join("; ");

    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Origin-Agent-Cluster", "?1");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    if (env.isProduction) {
      res.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains; preload"
      );
    }

    next();
  };
}

function noCache() {
  return (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    next();
  };
}

function issueCsrfToken(req, res) {
  if (req.session && !req.session.csrfBinding) {
    req.session.csrfBinding = randomToken(12);
  }

  return generateCsrfToken(req, res);
}

function validateCsrfRequest(req) {
  return validateRequest(req);
}

function requireCsrf(req, res, next) {
  if (validateCsrfRequest(req)) {
    return next();
  }

  return res.status(403).render("error", {
    pageTitle: "Invalid Request",
    statusCode: 403,
    message: "The request could not be verified. Refresh the page and try again.",
  });
}

function createRateLimiter({
  windowMs,
  maxRequests,
  message,
  skipSuccessfulRequests = false,
  skip,
}) {
  return rateLimit({
    windowMs,
    limit: maxRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests,
    skip,
    handler: (req, res) => {
      if (req.accepts("json") && !req.accepts("html")) {
        return res.status(429).json({ message });
      }

      return res.status(429).render("error", {
        pageTitle: "Too Many Requests",
        statusCode: 429,
        message,
      });
    },
  });
}

function clearCsrfCookie(res) {
  res.clearCookie(env.csrfCookieName, csrfCookieOptions);
}

module.exports = {
  clearCsrfCookie,
  createRateLimiter,
  issueCsrfToken,
  noCache,
  requestLogger,
  requireCsrf,
  securityHeaders,
  validateCsrfRequest,
};
