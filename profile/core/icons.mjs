import * as simpleIcons from "simple-icons";

const iconMap = new Map();
for (const entry of Object.values(simpleIcons)) {
  if (entry && typeof entry === "object" && entry.slug && entry.path) {
    iconMap.set(entry.slug.toLowerCase(), entry.path);
    iconMap.set(String(entry.title || "").toLowerCase(), entry.path);
  }
}

const NORMALIZATION_ALIASES = {
  "next.js": "nextdotjs",
  nextjs: "nextdotjs",
  "node.js": "nodedotjs",
  nodejs: "nodedotjs",
  node: "nodedotjs",
  "three.js": "threedotjs",
  threejs: "threedotjs",
  "tailwind css": "tailwindcss",
  tailwind: "tailwindcss",
  "c++": "cplusplus",
  cpp: "cplusplus",
  "c#": "csharp",
  csharp: "csharp",
  ".net": "dotnet",
  postgres: "postgresql",
  js: "javascript",
  ts: "typescript",
  "vue.js": "vuedotjs",
  vuejs: "vuedotjs",
  "react.js": "react",
  express: "express",
  "express.js": "express",
  "scikit-learn": "scikitlearn",
  aws: "amazonwebservices",
  gcp: "googlecloud"
};

const LINE_FALLBACKS = {
  globe: `<circle cx="12" cy="12" r="9" fill="none" stroke="COLOR" stroke-width="1.85"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" fill="none" stroke="COLOR" stroke-width="1.6"/>`,
  mail: `<rect x="3" y="5" width="18" height="14" rx="2.2" fill="none" stroke="COLOR" stroke-width="1.85"/><path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke="COLOR" stroke-width="1.85" stroke-linejoin="round"/>`,
  linkedin: `<rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="COLOR" stroke-width="1.85"/><circle cx="8" cy="8.2" r="1.2" fill="COLOR"/><path d="M8 11.2V17M12 17v-5.8m0 2.1c0-1.4 1-2.2 2.3-2.2 1.3 0 2.2.8 2.2 2.3V17" fill="none" stroke="COLOR" stroke-width="1.85" stroke-linecap="round"/>`,
  code: `<path d="M8 7 3 12l5 5M16 7l5 5-5 5M13.5 5l-3 14" fill="none" stroke="COLOR" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>`,
  terminal: `<rect x="3" y="4" width="18" height="16" rx="2.2" fill="none" stroke="COLOR" stroke-width="1.85"/><path d="m7 9 3 3-3 3M12.5 15h4.5" fill="none" stroke="COLOR" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>`
};

export function renderIcon(rawName, { x = 0, y = 0, size = 22, color = "#e11d48" } = {}) {
  const lower = String(rawName || "").trim().toLowerCase();
  const scale = (size / 24).toFixed(4);

  if (LINE_FALLBACKS[lower]) {
    return `<g transform="translate(${x},${y}) scale(${scale})">${LINE_FALLBACKS[lower].replaceAll("COLOR", color)}</g>`;
  }

  const normalized =
    NORMALIZATION_ALIASES[lower] ||
    lower
      .replaceAll("+", "plus")
      .replaceAll(".", "dot")
      .replace(/[^a-z0-9]/g, "");

  const pathD = iconMap.get(lower) || iconMap.get(normalized);
  if (pathD) {
    return `<g transform="translate(${x},${y}) scale(${scale})"><path d="${pathD}" fill="${color}"/></g>`;
  }

  return `<g transform="translate(${x},${y}) scale(${scale})">${LINE_FALLBACKS.code.replaceAll("COLOR", color)}</g>`;
}
