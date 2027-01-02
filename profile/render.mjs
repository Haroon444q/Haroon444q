import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildPalette } from "./core/palette.mjs";
import { buildEmbeddedFontCss } from "./core/fonts.mjs";
import { generateReadme } from "./core/readme.mjs";
import { validateCards } from "./core/validate.mjs";
import { extractVisibleText } from "./core/utils.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const rootDir = resolve(__dirname, "..");
export const configPath = resolve(__dirname, "config.json");
export const dataPath = resolve(__dirname, "data/github.json");
export const defaultCardsRoot = resolve(__dirname, "cards");
export const readmePath = resolve(rootDir, "README.md");

export const VALID_THEMES = ["matrix", "editorial", "terminal", "blueprint", "retro"];

export function buildSampleData(config) {
  const calendar = [];
  for (let i = 0; i < 364; i += 1) {
    const inLongest = i >= 168 && i <= 198; // 31-day deterministic sample streak
    if (inLongest) {
      calendar.push({ date: `sample-${i}`, count: 5 + (i % 6), level: 3 + (i % 2) });
      continue;
    }
    const wave = (Math.sin(i * 0.19) + Math.cos(i * 0.09) + 2) / 4;
    const hash = ((i * 31 + 7) % 13) / 13;
    const v = wave * 0.6 + hash * 0.4;
    const level = v < 0.30 ? 0 : v < 0.50 ? 1 : v < 0.70 ? 2 : v < 0.86 ? 3 : 4;
    calendar.push({ date: `sample-${i}`, count: level === 0 ? 0 : level * 2 + (i % 3), level });
  }
  return {
    isSample: true,
    user: {
      login: config?.user?.username || "linus-keller",
      name: config?.user?.headerName || "L. KELLER",
      followers: 84,
      repos: 19
    },
    stats: {
      contributions: 768,
      commits: 542,
      prs: 47,
      issues: 26,
      stars: 118,
      repos: 19,
      followers: 84
    },
    languages: [
      { name: "TypeScript", percent: 36.0 },
      { name: "Python", percent: 29.0 },
      { name: "JavaScript", percent: 17.0 },
      { name: "SQL", percent: 11.0 },
      { name: "C++", percent: 7.0 }
    ],
    streak: {
      total: 768,
      current: 12,
      longest: 31,
      longestStart: 168,
      longestEnd: 198,
      activeDays: 214
    },
    calendar
  };
}

export async function loadThemeModule(style) {
  const clean = String(style || "matrix").trim().toLowerCase();
  if (!VALID_THEMES.includes(clean)) {
    throw new Error(`Unknown theme style '${style}'. Valid themes: ${VALID_THEMES.join(", ")}`);
  }
  const modPath = resolve(__dirname, `themes/${clean}.mjs`);
  if (!existsSync(modPath)) {
    throw new Error(`Theme file missing for '${clean}' at ${modPath}. Valid themes: ${VALID_THEMES.join(", ")}`);
  }
  const mod = await import(pathToFileURL(modPath).href);
  const builder = Object.entries(mod).find(([k, v]) => typeof v === "function" && /^build.*Cards$/.test(k))?.[1];
  if (!builder) {
    throw new Error(`Theme '${clean}' does not export a build<Style>Cards function.`);
  }
  return {
    style: clean,
    builder,
    defaultPortraitEffect: mod.DEFAULT_PORTRAIT_EFFECT || "led-squares"
  };
}

async function resolveCardFontCss(card) {
  if (Array.isArray(card.fonts) && card.fonts.length > 0) {
    return buildEmbeddedFontCss(rootDir, card.fonts);
  }
  const visible = `${extractVisibleText(card.body)} ${card.extraChars || ""}`;
  const hasBold = /font-weight="(?:600|700|bold)"/.test(card.body);
  return buildEmbeddedFontCss(rootDir, visible, { includeBold: hasBold });
}

/**
 * Renders all light & dark SVGs for a config (with optional style/effect override).
 * If outCardsRoot is null, returns an in-memory map { light: Map, dark: Map } without touching disk.
 */
export async function renderProfile({
  config,
  data,
  styleOverride = null,
  outCardsRoot = defaultCardsRoot,
  writeReadme = true
}) {
  const style = styleOverride || config.theme?.style || "matrix";
  const themeMod = await loadThemeModule(style);
  const resolvedEffect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : themeMod.defaultPortraitEffect;

  const effectiveConfig = {
    ...config,
    theme: {
      ...(config.theme || {}),
      style: themeMod.style,
      portraitEffect: resolvedEffect
    }
  };

  const animation = effectiveConfig.theme.animation || "loop";
  const cycleSeconds = effectiveConfig.theme.cycleSeconds || 12;

  if (outCardsRoot) {
    await rm(outCardsRoot, { recursive: true, force: true });
    await mkdir(resolve(outCardsRoot, "light"), { recursive: true });
    await mkdir(resolve(outCardsRoot, "dark"), { recursive: true });
  }

  const buffers = { light: new Map(), dark: new Map() };

  for (const mode of ["light", "dark"]) {
    const palette = buildPalette(effectiveConfig.theme.accent || "crimson", mode);
    const cards = await themeMod.builder({
      rootDir,
      config: effectiveConfig,
      data,
      palette,
      animation,
      cycleSeconds
    });
    for (const card of cards) {
      const fontCss = await resolveCardFontCss(card);
      const svg = card.render(fontCss);
      if (outCardsRoot) {
        await writeFile(resolve(outCardsRoot, mode, `${card.name}.svg`), svg, "utf8");
      } else {
        buffers[mode].set(`${card.name}.svg`, svg);
      }
    }
  }

  const readme = generateReadme(effectiveConfig);
  if (outCardsRoot && writeReadme) {
    await writeFile(readmePath, readme, "utf8");
  }

  return {
    style: themeMod.style,
    resolvedEffect,
    animation,
    readme,
    buffers
  };
}

// CLI entrypoint
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const verbose = process.argv.includes("--verbose") || process.argv.includes("-v");
  const styleIdx = process.argv.indexOf("--style");
  const styleOverride = styleIdx >= 0 ? process.argv[styleIdx + 1] : null;

  const config = JSON.parse(await readFile(configPath, "utf8"));
  const data = existsSync(dataPath)
    ? JSON.parse(await readFile(dataPath, "utf8"))
    : buildSampleData(config);

  const result = await renderProfile({
    config,
    data,
    styleOverride,
    outCardsRoot: defaultCardsRoot,
    writeReadme: true
  });

  const validation = await validateCards(defaultCardsRoot);
  const headerKb = validation.files.find((f) => f.file === "dark/header.svg")?.sizeKb ?? 0;
  const maxFile = validation.files.reduce((a, b) => (b.sizeKb > a.sizeKb ? b : a), { file: "-", sizeKb: 0 });
  const totalKb = validation.files.reduce((s, r) => s + r.sizeKb, 0).toFixed(1);
  const status = validation.ok ? "PASS" : "FAIL";

  if (verbose) {
    for (const r of validation.files) {
      const tag = r.errors.length ? "FAIL" : r.warnings.length ? "WARN" : "PASS";
      const note = [...r.errors, ...r.warnings].join("; ");
      console.log(`[${tag}] ${r.file.padEnd(28)} ${String(r.sizeKb).padStart(6)} KB${note ? `  (${note})` : ""}`);
    }
  } else {
    for (const r of validation.files) {
      if (r.errors.length || r.warnings.length) {
        const tag = r.errors.length ? "FAIL" : "WARN";
        console.log(`[${tag}] ${r.file} (${r.sizeKb} KB): ${[...r.errors, ...r.warnings].join("; ")}`);
      }
    }
  }

  console.log(
    [
      `[render] ${status} · style=${result.style} · accent=${config.theme?.accent || "crimson"} · shader=${result.resolvedEffect}`,
      `[render] mode=${config.theme?.mode || "auto"} · animation=${result.animation} · data=${data.isSample ? "SAMPLE" : "LIVE"}`,
      `[render] svgs=${validation.files.length} · header=${headerKb.toFixed(1)} KB · max=${maxFile.sizeKb.toFixed(1)} KB (${maxFile.file}) · total=${totalKb} KB`,
      `[render] warnings=${validation.warnings.length} · errors=${validation.errors.length} · README.md updated`,
      `[render] preview: npm run preview`
    ].join("\n")
  );

  if (!validation.ok) process.exit(1);
}
