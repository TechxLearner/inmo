const { connectDatabase } = require("./config/database");
const seedService = require("./services/seedService");

let bootstrapPromise = null;

async function ensureAppReady() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await connectDatabase();
      await seedService.seedAll();
    })().catch((error) => {
      bootstrapPromise = null;
      throw error;
    });
  }

  return bootstrapPromise;
}

module.exports = {
  ensureAppReady,
};
