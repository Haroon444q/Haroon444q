import { existsSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { r1 } from "./utils.mjs";

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

function extractInitials(user) {
  const source = (user?.headerName || user?.username || "GH").trim();
  const parts = source.replace(/[^A-Za-z0-9\s-]/g, "").split(/[\s.-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "GH";
}

function hashSeed(str) {
  let h = 2166136261;
  for (const ch of String(str || "seed")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildFallbackRasterSvg(user, fallbackMode = "monogram") {
  if (fallbackMode === "geometric") {
    let seed = hashSeed(user?.username || user?.headerName || "studio");
    const cells = [];
    const n = 7;
    const cell = 44;
    const pad = 46;
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < Math.ceil(n / 2); c += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const lum = 95 + (seed % 160);
        if ((seed & 3) !== 0) {
          const hex = `#${lum.toString(16).padStart(2, "0").repeat(3)}`;
          const x1 = pad + c * cell;
          const x2 = pad + (n - 1 - c) * cell;
          const y = pad + r * cell;
          cells.push(`<rect x="${x1}" y="${y}" width="${cell - 4}" height="${cell - 4}" rx="6" fill="${hex}"/>`);
          if (x2 !== x1) {
            cells.push(`<rect x="${x2}" y="${y}" width="${cell - 4}" height="${cell - 4}" rx="6" fill="${hex}"/>`);
          }
        }
      }
    }
    return Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
        <rect width="400" height="400" fill="#000000"/>
        ${cells.join("")}
      </svg>`
    );
  }

  const initials = extractInitials(user);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
      <rect width="400" height="400" fill="#000000"/>
      <rect x="28" y="28" width="344" height="344" rx="44" fill="#000000" stroke="#a6a6a6" stroke-width="18"/>
      <circle cx="200" cy="200" r="132" fill="#3a3a3a"/>
      <text x="200" y="256" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="162" fill="#ffffff">${initials}</text>
    </svg>`
  );
}

/**
 * Loads portrait photo (or monogram/geometric fallback), applies crop (focus, zoom,
 * offsetX, offsetY), contrast, and radial vignette, returning normalized [0..1] pixels.
 */
export async function loadPortraitSample({ rootDir, portraitConfig = {}, user = {}, width = 40, height = 40 }) {
  const sourceRel = portraitConfig.source || "";
  const fullPath = sourceRel ? resolve(rootDir, sourceRel) : null;
  const hasPhoto = Boolean(fullPath && existsSync(fullPath));
  const fallbackMode = portraitConfig.fallback || "monogram";
  const input = hasPhoto ? fullPath : buildFallbackRasterSvg(user, fallbackMode);

  const cropCfg = portraitConfig.crop || {};
  const focus = cropCfg.focus || "attention";
  const zoom = Math.max(1.0, Math.min(2.2, Number(cropCfg.zoom) || 1.0));
  const offsetX = Math.max(-0.35, Math.min(0.35, Number(cropCfg.offsetX) || 0));
  const offsetY = Math.max(-0.35, Math.min(0.35, Number(cropCfg.offsetY) || 0));
  const contrast = Math.max(0.8, Math.min(1.6, Number(portraitConfig.contrast) || 1.15));
  const vignette = Math.max(0, Math.min(0.8, Number(portraitConfig.vignette ?? 0.35)));

  const sharpPos = focus === "top" ? "north" : focus;

  const baseSize = 400;
  let pipeline = sharp(input).resize(baseSize, baseSize, {
    fit: "cover",
    position: hasPhoto ? sharpPos : "center"
  });

  if (hasPhoto && (zoom > 1.001 || offsetX !== 0 || offsetY !== 0)) {
    const win = Math.max(40, Math.round(baseSize / zoom));
    const maxShift = baseSize - win;
    const left = Math.max(0, Math.min(maxShift, Math.round(maxShift / 2 + offsetX * baseSize)));
    const top = Math.max(0, Math.min(maxShift, Math.round(maxShift / 2 + offsetY * baseSize)));
    const buf = await pipeline.toBuffer();
    pipeline = sharp(buf).extract({ left, top, width: win, height: win });
  }

  const { data } = await pipeline
    .resize(width, height, { fit: "fill" })
    .grayscale()
    .linear(contrast, -128 * (contrast - 1))
    .raw()
    .toBuffer({ resolveWithObject: true });

  const matrix = [];
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  for (let r = 0; r < height; r += 1) {
    const row = [];
    for (let c = 0; c < width; c += 1) {
      let lum = data[r * width + c] / 255;
      if (vignette > 0) {
        const dx = (c - cx) / Math.max(1, cx);
        const dy = (r - cy) / Math.max(1, cy);
        const dist = Math.hypot(dx, dy);
        const fade = Math.max(0, 1 - Math.pow(dist / 1.35, 2.2) * vignette);
        lum *= fade;
      }
      row.push(Math.max(0, Math.min(1, lum)));
    }
    matrix.push(row);
  }

  return { matrix, width, height, isFallback: !hasPhoto };
}

/**
 * Computes visual weight [0..1] respecting luminance flip between dark & light mode:
 * - Real photos in dark mode:  bright facial highlights -> high weight (lit)
 * - Real photos in light mode: dark facial features     -> high weight (inked)
 * - Monogram/geometric fallback (drawn white-on-black): bright glyphs -> high weight in both modes
 */
function toWeight(lum, mode, isFallback) {
  const invert = mode === "light" && !isFallback;
  return invert ? 1 - lum : lum;
}

export function buildPortraitClassesCss(palette, animation = "loop", cycleSeconds = 12, { stepped = false } = {}) {
  const ramp = palette.portrait;
  const base =
    ramp.map((hex, i) => `.p${i}{fill:${hex}}`).join("") +
    `.sl{fill:none;stroke:${palette.accent};stroke-width:1.35;opacity:.92}` +
    `.br{fill:${palette.accent}}`;

  if (animation === "loop") {
    const easing = stepped ? "steps(4,end)" : "ease";
    const delays = Array.from({ length: 4 }, (_, d) => `.pd${d}{animation-delay:${(d * 0.1).toFixed(2)}s}`).join("");
    return `${base}@keyframes pPop{0%{opacity:.15}16%,88%{opacity:1}95%,100%{opacity:.15}}.pc{animation:pPop ${cycleSeconds}s ${easing} both}${delays}`;
  }
  return base;
}

/**
 * Renders any of the 5 shaders (+ monogram fallback) into compact SVG markup
 * fitting cleanly inside box (x, y, boxSize x boxSize).
 */
export async function renderPortrait({
  rootDir,
  effect = "led-squares",
  portraitConfig = {},
  user = {},
  palette,
  x,
  y,
  boxSize = 304,
  radius = 8,
  animation = "loop"
}) {
  const gridSize = Math.max(24, Math.min(56, Number(portraitConfig.gridSize) || 40));
  const resolvedEffect = effect === "monogram" ? "led-squares" : effect;
  const effectiveCfg = effect === "monogram" ? { ...portraitConfig, source: "", fallback: "monogram" } : portraitConfig;
  const rxAttr = radius > 0 ? ` rx="${radius}"` : "";

  if (resolvedEffect === "braille") {
    const cols = 22;
    const rows = 14;
    const sample = await loadPortraitSample({
      rootDir,
      portraitConfig: effectiveCfg,
      user,
      width: cols * 2,
      height: rows * 4
    });
    const dotBits = [
      [0, 0, 0x01],
      [1, 0, 0x02],
      [2, 0, 0x04],
      [0, 1, 0x08],
      [1, 1, 0x10],
      [2, 1, 0x20],
      [3, 0, 0x40],
      [3, 1, 0x80]
    ];
    const lines = [];
    const rawChars = [];
    const pad = 8;
    const innerW = boxSize - pad * 2;
    const innerH = boxSize - pad * 2;
    const lineH = innerH / rows;
    const fontSize = r1(Math.min(lineH * 0.86, innerW / (cols * 0.86)));
    const tx = r1(x + boxSize / 2);
    for (let r = 0; r < rows; r += 1) {
      let str = "";
      for (let c = 0; c < cols; c += 1) {
        let mask = 0;
        for (const [dr, dc, bit] of dotBits) {
          const w = toWeight(sample.matrix[r * 4 + dr][c * 2 + dc], palette.mode, sample.isFallback);
          if (w >= 0.4) mask |= bit;
        }
        str += String.fromCharCode(0x2800 + mask);
      }
      rawChars.push(str);
      lines.push(`<text x="${tx}" y="${r1(y + pad + (r + 0.8) * lineH)}">${str}</text>`);
    }
    const cls = animation === "loop" ? "br pc pd1" : "br";
    return {
      markup: `<defs><clipPath id="brClip"><rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr}/></clipPath></defs><rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} class="p0"/><g class="${cls}" font-size="${fontSize}" text-anchor="middle" clip-path="url(#brClip)">${lines.join("")}</g>`,
      extraChars: rawChars.join(""),
      isFallback: sample.isFallback
    };
  }

  if (resolvedEffect === "scanlines") {
    const numLines = 36;
    const cols = 48;
    const sample = await loadPortraitSample({
      rootDir,
      portraitConfig: effectiveCfg,
      user,
      width: cols,
      height: numLines
    });
    const rowStep = boxSize / (numLines + 1);
    const colStep = boxSize / (cols - 1);
    const amp = rowStep * 0.78;
    const groups = Array.from({ length: 4 }, () => []);
    for (let r = 0; r < numLines; r += 1) {
      const baseY = y + (r + 1) * rowStep;
      const pts = [];
      for (let c = 0; c < cols; c += 1) {
        const w = toWeight(sample.matrix[r][c], palette.mode, sample.isFallback);
        pts.push(`${c === 0 ? "M" : "L"}${r1(x + c * colStep)},${r1(baseY - w * amp)}`);
      }
      const bucket = animation === "loop" ? Math.min(3, Math.floor((r / numLines) * 4)) : 0;
      groups[bucket].push(pts.join(""));
    }
    const paths = groups
      .map((ds, d) => {
        if (!ds.length) return "";
        const cls = animation === "loop" ? `sl pc pd${d}` : "sl";
        return `<path class="${cls}" d="${ds.join("")}"/>`;
      })
      .join("");
    return {
      markup: `<rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} class="p0"/>${paths}`,
      extraChars: "",
      isFallback: sample.isFallback
    };
  }

  const sample = await loadPortraitSample({
    rootDir,
    portraitConfig: effectiveCfg,
    user,
    width: gridSize,
    height: gridSize
  });

  const step = boxSize / gridSize;
  const gap = Math.max(1.0, step * 0.18);
  const cell = step - gap;

  if (resolvedEffect === "halftone") {
    const maxR = step * 0.48;
    const groups = new Map();
    for (let r = 0; r < gridSize; r += 1) {
      for (let c = 0; c < gridSize; c += 1) {
        const w = toWeight(sample.matrix[r][c], palette.mode, sample.isFallback);
        if (w < 0.09) continue;
        const rad = Math.max(0.6, Math.sqrt(w) * maxR);
        const idx = Math.max(1, Math.min(6, Math.round(w * 6)));
        const d = animation === "loop" ? (Math.floor((r + c) / 14) & 3) : -1;
        const key = `${idx}:${d}`;
        let list = groups.get(key);
        if (!list) {
          list = [];
          groups.set(key, list);
        }
        list.push(`<circle cx="${r1(x + (c + 0.5) * step)}" cy="${r1(y + (r + 0.5) * step)}" r="${r1(rad)}"/>`);
      }
    }
    const gMarkup = [];
    for (const [key, list] of groups.entries()) {
      const [idx, d] = key.split(":");
      const cls = Number(d) >= 0 ? `p${idx} pc pd${d}` : `p${idx}`;
      gMarkup.push(`<g class="${cls}">${list.join("")}</g>`);
    }
    return {
      markup: `<rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} class="p0"/>${gMarkup.join("")}`,
      extraChars: "",
      isFallback: sample.isFallback
    };
  }

  if (resolvedEffect === "dither") {
    // 4x4 Bayer ordered 1-bit dithering, merged horizontal spans into compact single <path> per delay band
    const cellH = r1(cell);
    const bands = Array.from({ length: 4 }, () => []);
    for (let r = 0; r < gridSize; r += 1) {
      const band = animation === "loop" ? Math.min(3, Math.floor((r / gridSize) * 4)) : 0;
      const ry = r1(y + r * step);
      let runStart = -1;
      for (let c = 0; c <= gridSize; c += 1) {
        let on = false;
        if (c < gridSize) {
          const w = toWeight(sample.matrix[r][c], palette.mode, sample.isFallback);
          const threshold = (BAYER_4X4[r & 3][c & 3] + 0.5) / 16;
          on = w > threshold;
        }
        if (on && runStart === -1) {
          runStart = c;
        } else if (!on && runStart !== -1) {
          const rx = r1(x + runStart * step);
          const rw = r1((c - runStart) * step - gap * 0.45);
          bands[band].push(`M${rx},${ry}h${rw}v${cellH}h-${rw}z`);
          runStart = -1;
        }
      }
    }
    const paths = bands
      .map((ds, b) => {
        if (!ds.length) return "";
        const cls = animation === "loop" ? `p5 pc pd${b}` : "p5";
        return `<path class="${cls}" d="${ds.join("")}"/>`;
      })
      .join("");
    return {
      markup: `<rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} class="p0"/>${paths}`,
      extraChars: "",
      isFallback: sample.isFallback
    };
  }

  // Default: led-squares
  // Base empty LED grid is a tiny SVG <pattern>; active cells grouped by (shade p1..p6, delay pd0..pd3)
  const cellStr = r1(cell);
  const stepStr = r1(step);
  const groups = new Map();
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const w = toWeight(sample.matrix[r][c], palette.mode, sample.isFallback);
      const idx = w < 0.1 ? 0 : Math.max(1, Math.min(6, Math.round(w * 6)));
      if (idx === 0) continue;
      const d = animation === "loop" ? (Math.floor((r + c) / 16) & 3) : -1;
      const key = `${idx}:${d}`;
      let list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(`<use href="#c" x="${r1(x + c * step)}" y="${r1(y + r * step)}"/>`);
    }
  }
  const gMarkup = [];
  for (const [key, list] of groups.entries()) {
    const [idx, d] = key.split(":");
    const cls = Number(d) >= 0 ? `p${idx} pc pd${d}` : `p${idx}`;
    gMarkup.push(`<g class="${cls}">${list.join("")}</g>`);
  }
  const pat = `<pattern id="p0g" width="${stepStr}" height="${stepStr}" patternUnits="userSpaceOnUse" x="${r1(x)}" y="${r1(y)}"><rect width="${cellStr}" height="${cellStr}" rx="1.5" class="p0"/></pattern>`;
  return {
    markup: `<defs><rect id="c" width="${cellStr}" height="${cellStr}" rx="1.5"/>${pat}</defs><rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} fill="${palette.card}"/><rect x="${r1(x)}" y="${r1(y)}" width="${boxSize}" height="${boxSize}"${rxAttr} fill="url(#p0g)"/>${gMarkup.join("")}`,
    extraChars: "",
    isFallback: sample.isFallback
  };
}
