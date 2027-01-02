import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import subsetFont from "subset-font";

export const FONT_REGISTRY = {
  "jetbrains-mono": {
    family: "JetBrains Mono",
    weights: {
      400: "JetBrainsMono-Regular.ttf",
      700: "JetBrainsMono-Bold.ttf"
    }
  },
  "space-grotesk": {
    family: "Space Grotesk",
    weights: {
      700: "SpaceGrotesk-Bold.ttf"
    }
  },
  "ibm-plex-mono": {
    family: "IBM Plex Mono",
    weights: {
      400: "IBMPlexMono-Regular.ttf",
      600: "IBMPlexMono-SemiBold.ttf"
    }
  },
  silkscreen: {
    family: "Silkscreen",
    weights: {
      400: "Silkscreen-Regular.ttf"
    }
  }
};

const fontCache = new Map();
const subsetCache = new Map();

async function loadFontFile(rootDir, filename) {
  const full = resolve(rootDir, "profile/fonts", filename);
  if (fontCache.has(full)) return fontCache.get(full);
  if (!existsSync(full)) return null;
  const buf = await readFile(full);
  fontCache.set(full, buf);
  return buf;
}

function uniqueChars(text) {
  const set = new Set(" ");
  for (const ch of String(text || "")) {
    if (ch.charCodeAt(0) >= 32) set.add(ch);
  }
  return [...set].sort().join("");
}

async function subsetToBase64(rootDir, filename, chars) {
  const key = `${rootDir}|${filename}|${chars}`;
  if (subsetCache.has(key)) return subsetCache.get(key);
  const buf = await loadFontFile(rootDir, filename);
  if (!buf) return null;
  const woff2 = await subsetFont(buf, chars, { targetFormat: "woff2" });
  const b64 = Buffer.from(woff2).toString("base64");
  subsetCache.set(key, b64);
  return b64;
}

/**
 * Subsets one or more bundled offline TTF fonts to ONLY the characters rendered
 * in each requested font family/weight on a single SVG card.
 *
 * Accepts either:
 * - An array of requests: [{ id: 'space-grotesk', weight: 700, text: '...' }, ...]
 * - Legacy signature: (rootDir, textContent, { includeBold })
 */
export async function buildEmbeddedFontCss(rootDir, input, legacyOpts = {}) {
  let requests;
  if (Array.isArray(input)) {
    requests = input;
  } else {
    const text = String(input || "");
    const includeBold = legacyOpts.includeBold !== false;
    requests = [{ id: "jetbrains-mono", weight: 400, text }];
    if (includeBold) requests.push({ id: "jetbrains-mono", weight: 700, text });
  }

  // Merge duplicate (id, weight) entries so each face is emitted once per card
  const merged = new Map();
  for (const req of requests) {
    const spec = FONT_REGISTRY[req.id];
    if (!spec) continue;
    const weights = Array.isArray(req.weights) ? req.weights : [req.weight ?? Number(Object.keys(spec.weights)[0])];
    for (const w of weights) {
      const resolvedW = spec.weights[w] ? w : Number(Object.keys(spec.weights)[0]);
      const key = `${req.id}:${resolvedW}`;
      const prev = merged.get(key) || { id: req.id, family: spec.family, weight: resolvedW, file: spec.weights[resolvedW], text: "" };
      prev.text += String(req.text || "");
      merged.set(key, prev);
    }
  }

  const rules = [];
  for (const item of merged.values()) {
    const chars = uniqueChars(item.text);
    if (chars.length <= 1) continue;
    const b64 = await subsetToBase64(rootDir, item.file, chars);
    if (!b64) continue;
    rules.push(
      `@font-face{font-family:'${item.family}';src:url(data:font/woff2;base64,${b64}) format('woff2');font-weight:${item.weight};font-style:normal;font-display:block;}`
    );
  }

  return rules.join("");
}
