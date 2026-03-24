import { inject as injectAnalytics } from "/vendor/vercel/analytics/index.mjs";
import { injectSpeedInsights } from "/vendor/vercel/speed-insights/index.mjs";

function shouldLoadObservability() {
  return document.documentElement.dataset.observability === "enabled";
}

if (shouldLoadObservability()) {
  injectAnalytics({
    framework: "express",
    mode: "production",
  });

  injectSpeedInsights({
    framework: "express",
  });
}
