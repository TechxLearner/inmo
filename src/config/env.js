require("dotenv").config({ quiet: true });

const path = require("path");
const Joi = require("joi");

const rootDir = path.resolve(__dirname, "..", "..");

const developmentSessionSecret =
  "development-inmo-session-secret-change-this-before-production";

const envSchema = Joi.object({
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  NODE_ENV: Joi.string().valid("development", "production", "test").default("development"),
  MONGODB_URI: Joi.string()
    .trim()
    .pattern(/^mongodb(\+srv)?:\/\//, "MongoDB connection string")
    .default("mongodb://127.0.0.1:27017/inmo"),
  SESSION_SECRET: Joi.string().min(32).default(developmentSessionSecret),
  SESSION_TTL_HOURS: Joi.number().integer().min(1).max(24 * 90).default(168),
  SESSION_COLLECTION_NAME: Joi.string().trim().min(1).max(64).default("sessions"),
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(10).optional(),
  MAX_UPLOAD_MB: Joi.number().integer().min(1).max(250).default(80),
  CLOUDINARY_CLOUD_NAME: Joi.string().allow("").default(""),
  CLOUDINARY_API_KEY: Joi.string().allow("").default(""),
  CLOUDINARY_API_SECRET: Joi.string().allow("").default(""),
  CLOUDINARY_FOLDER: Joi.string().trim().min(1).default("inmo/videos"),
  ADMIN_USERNAME: Joi.string()
    .trim()
    .lowercase()
    .pattern(/^[a-z0-9._-]{3,24}$/)
    .default("admin"),
  ADMIN_PASSWORD: Joi.string().min(6).max(128).default("admin123"),
  ADMIN_DISPLAY_NAME: Joi.string().trim().min(2).max(60).default("INMO Admin"),
  LOG_FORMAT: Joi.string().valid("combined", "common", "dev", "short", "tiny").optional(),
}).unknown(true);

const { error, value } = envSchema.validate(process.env, {
  abortEarly: false,
  convert: true,
});

if (error) {
  throw new Error(`Invalid environment configuration:\n${error.details.map((detail) => `- ${detail.message}`).join("\n")}`);
}

const env = {
  appName: "INMO",
  rootDir,
  port: value.PORT,
  nodeEnv: value.NODE_ENV,
  mongoUri: value.MONGODB_URI,
  sessionSecret: value.SESSION_SECRET,
  sessionTtlHours: value.SESSION_TTL_HOURS,
  sessionCollectionName: value.SESSION_COLLECTION_NAME,
  trustProxyHops:
    typeof value.TRUST_PROXY_HOPS === "number"
      ? value.TRUST_PROXY_HOPS
      : value.NODE_ENV === "production"
        ? 1
        : 0,
  maxUploadMb: value.MAX_UPLOAD_MB,
  cloudinaryCloudName: value.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: value.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: value.CLOUDINARY_API_SECRET,
  cloudinaryFolder: value.CLOUDINARY_FOLDER,
  seedAdminUsername: value.ADMIN_USERNAME,
  seedAdminPassword: value.ADMIN_PASSWORD,
  seedAdminDisplayName: value.ADMIN_DISPLAY_NAME,
};

env.isProduction = env.nodeEnv === "production";
env.cloudinaryConfigured = Boolean(
  env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
);
env.logFormat = value.LOG_FORMAT || (env.isProduction ? "combined" : "dev");
env.cookieName = env.isProduction ? "__Host-inmo.sid" : "inmo_session";
env.csrfCookieName = env.isProduction ? "__Host-inmo.x-csrf-token" : "inmo_csrf";

if (env.isProduction) {
  const configurationErrors = [];

  if (env.sessionSecret === developmentSessionSecret) {
    configurationErrors.push("SESSION_SECRET must be set to a strong, unique production secret.");
  }

  if (env.seedAdminPassword === "admin123") {
    configurationErrors.push("ADMIN_PASSWORD must be changed before running in production.");
  }

  if (configurationErrors.length) {
    throw new Error(`Unsafe production configuration:\n- ${configurationErrors.join("\n- ")}`);
  }
}

module.exports = env;
