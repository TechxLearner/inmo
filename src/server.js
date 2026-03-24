const env = require("./config/env");
const { connectDatabase, disconnectDatabase } = require("./config/database");
const seedService = require("./services/seedService");

async function bootstrap() {
  await connectDatabase();
  await seedService.seedAll();

  if (process.argv.includes("--seed-only")) {
    console.log("Seed completed.");
    await disconnectDatabase();
    return;
  }

  const app = require("./app");

  app.listen(env.port, () => {
    console.log(`INMO running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start INMO:", error);
  process.exitCode = 1;
});

process.on("SIGINT", async () => {
  await disconnectDatabase().catch(() => {});
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await disconnectDatabase().catch(() => {});
  process.exit(0);
});
