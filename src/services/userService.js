const env = require("../config/env");
const User = require("../models/User");
const { hashPassword } = require("../lib/security");

async function listUsers() {
  return User.find({}).sort({ createdAt: 1 }).lean();
}

async function ensureSeedUsers() {
  const existingAdmin = await User.findOne({ username: env.seedAdminUsername });

  if (!existingAdmin) {
    const passwordRecord = hashPassword(env.seedAdminPassword);

    await User.create({
      username: env.seedAdminUsername,
      displayName: env.seedAdminDisplayName,
      role: "admin",
      passwordHash: passwordRecord.hash,
      passwordSalt: passwordRecord.salt,
    });
  }

  return listUsers();
}

async function findByUsername(username) {
  return User.findOne({ username: String(username || "").trim().toLowerCase() }).lean();
}

async function findById(id) {
  return User.findById(id).lean();
}

async function markLastLogin(id) {
  await User.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } });
}

async function updateUsername(id, username) {
  return User.findByIdAndUpdate(
    id,
    {
      $set: {
        username: String(username || "").trim().toLowerCase(),
      },
    },
    { new: true, runValidators: true }
  ).lean();
}

async function updatePassword(id, nextPassword) {
  const passwordRecord = hashPassword(nextPassword);

  return User.findByIdAndUpdate(
    id,
    {
      $set: {
        passwordHash: passwordRecord.hash,
        passwordSalt: passwordRecord.salt,
        passwordChangedAt: new Date(),
      },
    },
    { new: true }
  ).lean();
}

module.exports = {
  ensureSeedUsers,
  findById,
  findByUsername,
  listUsers,
  markLastLogin,
  updatePassword,
  updateUsername,
};
