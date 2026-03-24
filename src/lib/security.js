const crypto = require("crypto");

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return {
    salt,
    hash: crypto.scryptSync(String(password || ""), salt, 64).toString("hex"),
  };
}

function verifyPassword(password, salt, expectedHash) {
  if (!salt || !expectedHash) {
    return false;
  }

  const candidate = crypto.scryptSync(String(password || ""), salt, 64).toString("hex");
  const expected = Buffer.from(expectedHash, "hex");
  const actual = Buffer.from(candidate, "hex");

  if (expected.length !== actual.length) {
    return false;
  }

  return crypto.timingSafeEqual(expected, actual);
}

function randomToken(size = 32) {
  return crypto.randomBytes(size).toString("hex");
}

module.exports = {
  hashPassword,
  randomToken,
  verifyPassword,
};
