const mongoose = require("mongoose");

const videoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    speaker: {
      type: String,
      trim: true,
      default: "INMO",
    },
    categorySlug: {
      type: String,
      required: true,
      index: true,
    },
    categoryLabel: {
      type: String,
      required: true,
    },
    sourceType: {
      type: String,
      enum: ["cloudinary", "youtube", "direct"],
      default: "cloudinary",
    },
    videoUrl: {
      type: String,
      required: true,
      trim: true,
    },
    embedUrl: {
      type: String,
      default: "",
      trim: true,
    },
    posterUrl: {
      type: String,
      default: "",
      trim: true,
    },
    youtubeId: {
      type: String,
      default: "",
      trim: true,
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
    },
    durationText: {
      type: String,
      default: "New",
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    cloudinary: {
      publicId: {
        type: String,
        default: "",
      },
      secureUrl: {
        type: String,
        default: "",
      },
      bytes: {
        type: Number,
        default: 0,
      },
      originalFilename: {
        type: String,
        default: "",
      },
    },
    posterCloudinary: {
      publicId: {
        type: String,
        default: "",
      },
      secureUrl: {
        type: String,
        default: "",
      },
      bytes: {
        type: Number,
        default: 0,
      },
      originalFilename: {
        type: String,
        default: "",
      },
    },
  },
  {
    timestamps: true,
  }
);

videoSchema.index({ categorySlug: 1, createdAt: -1 });

module.exports = mongoose.models.Video || mongoose.model("Video", videoSchema);
