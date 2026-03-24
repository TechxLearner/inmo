const mongoose = require("mongoose");
const Video = require("../models/Video");
const User = require("../models/User");
const { buildCloudinaryPoster, deleteCloudinaryAsset } = require("../lib/cloudinary");
const { detectVideoSource, humanizeNumber, normalizeCategory } = require("../lib/video");

const seededVideos = [
  {
    title: "Morning Fire",
    description:
      "Start the day with sharp focus, momentum, and a disciplined routine that resets your energy.",
    speaker: "INMO",
    category: "motivation",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  },
  {
    title: "Gym Mode Activated",
    description:
      "A hard-hitting gym reel about consistency, body control, and earning visible progress.",
    speaker: "Coach Arjun",
    category: "gym",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
  },
  {
    title: "Osho Calm Focus",
    description:
      "A calm reflection reel around awareness, silence, and removing noise from your routine.",
    speaker: "Osho Clips",
    category: "osho",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  },
  {
    title: "Discipline Beats Mood",
    description:
      "The message here is simple: discipline must lead on the days when motivation disappears.",
    speaker: "INMO",
    category: "mindset",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
  },
  {
    title: "Build Your Own Path",
    description:
      "A short reel about ignoring noise, moving fast, and building a life with intention.",
    speaker: "INMO",
    category: "other",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
  },
  {
    title: "Focus Shift",
    description:
      "A minimal, cinematic watch about cutting distractions and choosing consistent effort.",
    speaker: "Mentor Lab",
    category: "motivation",
    videoUrl:
      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
  },
];

async function listVideos() {
  return Video.find({})
    .sort({ createdAt: -1 })
    .populate("uploadedBy", "displayName username role")
    .lean();
}

async function ensureSeedVideos() {
  const count = await Video.countDocuments();
  if (count > 0) {
    return listVideos();
  }

  const adminUser = await User.findOne({ role: "admin" }).lean();
  if (!adminUser) {
    return [];
  }

  const documents = seededVideos.map((video, index) => {
    const category = normalizeCategory(video.category);
    const source = detectVideoSource(video.videoUrl);

    return {
      title: video.title,
      description: video.description,
      speaker: video.speaker,
      categorySlug: category.slug,
      categoryLabel: category.label,
      sourceType: source.sourceType,
      videoUrl: source.videoUrl,
      embedUrl: source.embedUrl,
      posterUrl: source.posterUrl,
      youtubeId: source.youtubeId,
      views: 14000 + index * 3700,
      durationText: `${2 + index}:${String((index * 7 + 11) % 60).padStart(2, "0")}`,
      uploadedBy: adminUser._id,
    };
  });

  await Video.insertMany(documents);
  return listVideos();
}

function decorateVideo(video) {
  const uploadedBy = video.uploadedBy || null;
  const id = String(video._id || video.id);

  return {
    ...video,
    id,
    posterUrl: video.posterUrl || `/poster/${id}.svg`,
    viewsLabel: humanizeNumber(video.views),
    uploaderName: uploadedBy?.displayName || uploadedBy?.username || "Admin",
    uploaderRole: uploadedBy?.role || "admin",
    cloudinaryUrl: video.cloudinary?.secureUrl || "",
    posterCloudinaryUrl: video.posterCloudinary?.secureUrl || "",
  };
}

async function getCatalog({ category = "all", search = "" } = {}) {
  const videos = await listVideos();
  const searchTerm = String(search || "").trim().toLowerCase();

  const filtered = videos.filter((video) => {
    const matchesCategory = category === "all" || video.categorySlug === category;
    const matchesSearch =
      !searchTerm ||
      video.title.toLowerCase().includes(searchTerm) ||
      video.description.toLowerCase().includes(searchTerm) ||
      String(video.speaker || "").toLowerCase().includes(searchTerm);

    return matchesCategory && matchesSearch;
  });

  const categoryMap = new Map();
  for (const video of videos) {
    const current = categoryMap.get(video.categorySlug) || {
      slug: video.categorySlug,
      label: video.categoryLabel,
      count: 0,
    };

    current.count += 1;
    categoryMap.set(video.categorySlug, current);
  }

  return {
    videos: filtered.map(decorateVideo),
    categories: [
      { slug: "all", label: "All", count: videos.length },
      ...Array.from(categoryMap.values()).sort((left, right) =>
        left.label.localeCompare(right.label)
      ),
    ],
  };
}

async function findVideoById(id) {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const video = await Video.findById(id)
    .populate("uploadedBy", "displayName username role")
    .lean();

  return video ? decorateVideo(video) : null;
}

async function getRelatedVideos(video, limit = 5) {
  const videos = await listVideos();

  return videos
    .filter((entry) => String(entry._id) !== String(video.id))
    .sort((left, right) => {
      const leftScore = left.categorySlug === video.categorySlug ? 1 : 0;
      const rightScore = right.categorySlug === video.categorySlug ? 1 : 0;
      if (leftScore !== rightScore) {
        return rightScore - leftScore;
      }

      return new Date(right.createdAt) - new Date(left.createdAt);
    })
    .slice(0, limit)
    .map(decorateVideo);
}

async function createVideo({ value, files, user }) {
  const videoFile = files?.videoFile?.[0] || null;
  const posterFile = files?.posterFile?.[0] || null;
  const baseVideo = {
    title: value.title,
    description: value.description,
    speaker: value.speaker || user.displayName || user.username,
    categorySlug: value.category.slug,
    categoryLabel: value.category.label,
    views: 0,
    durationText: "New",
    uploadedBy: user._id || user.id,
  };

  if (value.sourceMode === "upload" && videoFile) {
    baseVideo.sourceType = "cloudinary";
    baseVideo.videoUrl = videoFile.path;
    baseVideo.posterUrl =
      posterFile?.path || value.posterUrl || buildCloudinaryPoster(videoFile.filename);
    baseVideo.cloudinary = {
      publicId: videoFile.filename,
      secureUrl: videoFile.path,
      bytes: videoFile.size || 0,
      originalFilename: videoFile.originalname || "",
    };
  } else if (value.source) {
    baseVideo.sourceType = value.source.sourceType;
    baseVideo.videoUrl = value.source.videoUrl;
    baseVideo.embedUrl = value.source.embedUrl;
    baseVideo.youtubeId = value.source.youtubeId;
    baseVideo.posterUrl = posterFile?.path || value.posterUrl || value.source.posterUrl || "";
  }

  if (posterFile) {
    baseVideo.posterCloudinary = {
      publicId: posterFile.filename,
      secureUrl: posterFile.path,
      bytes: posterFile.size || 0,
      originalFilename: posterFile.originalname || "",
    };
  }

  const createdVideo = await Video.create(baseVideo);
  const populated = await Video.findById(createdVideo._id)
    .populate("uploadedBy", "displayName username role")
    .lean();

  return decorateVideo(populated);
}

async function deleteVideo(id) {
  if (!mongoose.isValidObjectId(id)) {
    return false;
  }

  const video = await Video.findById(id).lean();
  if (!video) {
    return false;
  }

  await Video.deleteOne({ _id: id });

  if (video.cloudinary?.publicId) {
    await deleteCloudinaryAsset(video.cloudinary.publicId).catch(() => {});
  }

  if (video.posterCloudinary?.publicId) {
    await deleteCloudinaryAsset(video.posterCloudinary.publicId, "image").catch(() => {});
  }

  return true;
}

module.exports = {
  createVideo,
  deleteVideo,
  ensureSeedVideos,
  findVideoById,
  getCatalog,
  getRelatedVideos,
  listVideos,
};
