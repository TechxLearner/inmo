const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const env = require("./env");

const sessionTtlMs = env.sessionTtlHours * 60 * 60 * 1000;

const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: env.isProduction,
  maxAge: sessionTtlMs,
  path: "/",
};

const sessionStore = MongoStore.create({
  mongoUrl: env.mongoUri,
  mongoOptions: {
    serverSelectionTimeoutMS: 5000,
  },
  collectionName: env.sessionCollectionName,
  ttl: Math.floor(sessionTtlMs / 1000),
  autoRemove: "native",
  touchAfter: 24 * 60 * 60,
  stringify: false,
  timestamps: true,
});

const sessionMiddleware = session({
  name: env.cookieName,
  secret: env.sessionSecret,
  resave: false,
  rolling: true,
  saveUninitialized: false,
  unset: "destroy",
  proxy: env.isProduction,
  store: sessionStore,
  cookie: sessionCookieOptions,
});

function regenerateRequestSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function saveRequestSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function destroyRequestSession(req) {
  return new Promise((resolve, reject) => {
    if (!req.session) {
      resolve();
      return;
    }

    req.session.destroy((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function destroySessionsForUser(userId, options = {}) {
  const collection = await sessionStore.collectionP;
  const query = {
    "session.userId": String(userId),
  };

  if (options.excludeSessionId && typeof sessionStore.computeStorageId === "function") {
    query._id = {
      $ne: sessionStore.computeStorageId(options.excludeSessionId),
    };
  }

  await collection.deleteMany(query);
}

function clearSessionCookie(res) {
  res.clearCookie(env.cookieName, sessionCookieOptions);
}

module.exports = {
  clearSessionCookie,
  destroyRequestSession,
  destroySessionsForUser,
  regenerateRequestSession,
  saveRequestSession,
  sessionCookieOptions,
  sessionMiddleware,
  sessionStore,
  sessionTtlMs,
};
