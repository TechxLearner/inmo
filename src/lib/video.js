function slugify(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleCase(input) {
  return String(input || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function normalizeCategory(rawCategory) {
  const slug = slugify(rawCategory) || "other";
  return {
    slug,
    label: titleCase(rawCategory || "Other"),
  };
}

function parseYouTubeId(url) {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace(/^www\./, "");

    if (hostname === "youtu.be") {
      return parsed.pathname.slice(1);
    }

    if (hostname === "youtube.com" || hostname === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        return parsed.searchParams.get("v");
      }

      if (parsed.pathname.startsWith("/embed/")) {
        return parsed.pathname.split("/embed/")[1];
      }

      if (parsed.pathname.startsWith("/shorts/")) {
        return parsed.pathname.split("/shorts/")[1];
      }
    }
  } catch (error) {
    return null;
  }

  return null;
}

function detectVideoSource(rawUrl) {
  const url = String(rawUrl || "").trim();

  if (!url) {
    return null;
  }

  let parsed;

  try {
    parsed = new URL(url);
  } catch (error) {
    return null;
  }

  if (!/^https?:$/i.test(parsed.protocol)) {
    return null;
  }

  const youtubeId = parseYouTubeId(url);

  if (youtubeId) {
    return {
      sourceType: "youtube",
      videoUrl: url,
      embedUrl: `https://www.youtube.com/embed/${youtubeId}`,
      posterUrl: `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`,
      youtubeId,
    };
  }

  return {
    sourceType: "direct",
    videoUrl: url,
    embedUrl: "",
    posterUrl: "",
    youtubeId: "",
  };
}

function humanizeNumber(value) {
  const number = Number(value || 0);

  if (number >= 1000000) {
    return `${(number / 1000000).toFixed(1)}M`;
  }

  if (number >= 1000) {
    return `${(number / 1000).toFixed(1)}K`;
  }

  return `${number}`;
}

module.exports = {
  detectVideoSource,
  humanizeNumber,
  normalizeCategory,
  slugify,
  titleCase,
};
