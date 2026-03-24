const {
  clearSessionCookie,
  destroyRequestSession,
  destroySessionsForUser,
  regenerateRequestSession,
  saveRequestSession,
} = require("../config/session");
const { randomToken } = require("../lib/security");

async function createAuthenticatedSession(req, user) {
  await regenerateRequestSession(req);
  req.session.userId = String(user._id || user.id);
  req.session.role = user.role;
  req.session.csrfBinding = randomToken(12);
  await saveRequestSession(req);
}

async function destroyAuthenticatedSession(req, res) {
  clearSessionCookie(res);
  await destroyRequestSession(req);
}

module.exports = {
  clearSessionCookie,
  createAuthenticatedSession,
  destroyAuthenticatedSession,
  destroySessionsForUser,
};
