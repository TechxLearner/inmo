const userService = require("./userService");
const videoService = require("./videoService");

async function seedAll() {
  await userService.ensureSeedUsers();
  await videoService.ensureSeedVideos();
}

module.exports = {
  seedAll,
};
