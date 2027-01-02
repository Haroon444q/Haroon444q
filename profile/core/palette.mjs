// Zero-dependency OKLCH color generator with sRGB chroma-bisection gamut clamping.

export const ACCENT_PRESETS = {
  crimson: "#e11d48",
  cobalt: "#2563eb",
  emerald: "#10b981",
  amber: "#f59e0b",
  violet: "#7c3aed",
  cyan: "#06b6d4",
  rose: "#f43f5e",
  orange: "#f97316",
  mono: "#71717a"
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function hexToRgb(hex) {
  const clean = String(hex).trim().replace(/^#/, "");
  const full = clean.length === 3
    ? clean.split("").map((ch) => ch + ch).join("")
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Invalid hex color: '${hex}'`);
  }
  const n = parseInt(full, 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255
  };
}

function rgbToHex(r, g, b) {
  const byte = (x) => Math.round(clamp01(x) * 255).toString(16).padStart(2, "0");
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

export function rgbToOklch({ r, g, b }) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  const C = Math.hypot(a, b_);
  let H = (Math.atan2(b_, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

function oklchToLinearRgb(L, C, H) {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  };
}

function inSrgbGamut({ r, g, b }) {
  const eps = 1e-6;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

export function oklchToHex(L, C, H) {
  const safeL = clamp01(L);
  let lo = 0;
  let hi = Math.max(0, C);

  if (inSrgbGamut(oklchToLinearRgb(safeL, hi, H))) {
    const lin = oklchToLinearRgb(safeL, hi, H);
    return rgbToHex(linearToSrgb(lin.r), linearToSrgb(lin.g), linearToSrgb(lin.b));
  }

  for (let i = 0; i < 22; i += 1) {
    const mid = (lo + hi) / 2;
    if (inSrgbGamut(oklchToLinearRgb(safeL, mid, H))) lo = mid;
    else hi = mid;
  }

  const lin = oklchToLinearRgb(safeL, lo, H);
  return rgbToHex(linearToSrgb(lin.r), linearToSrgb(lin.g), linearToSrgb(lin.b));
}

export function resolveAccentHex(accentInput) {
  const raw = String(accentInput || "crimson").trim().toLowerCase();
  if (raw in ACCENT_PRESETS) return ACCENT_PRESETS[raw];
  if (/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw)) {
    return raw.startsWith("#") ? raw : `#${raw}`;
  }
  throw new Error(
    `Unknown accent '${accentInput}'. Use preset (${Object.keys(ACCENT_PRESETS).join(", ")}) or a 6-digit hex color.`
  );
}

export function buildPalette(accentInput = "crimson", mode = "dark") {
  const isMono = String(accentInput || "").trim().toLowerCase() === "mono";
  const hex = resolveAccentHex(accentInput);
  const { C, H } = rgbToOklch(hexToRgb(hex));
  const cBase = isMono ? 0 : Math.max(0.11, Math.min(0.24, C));

  if (mode === "light") {
    return {
      mode: "light",
      accentName: accentInput,
      card: oklchToHex(0.985, cBase * 0.035, H),
      cardSubtle: oklchToHex(0.952, cBase * 0.065, H),
      border: oklchToHex(0.862, cBase * 0.12, H),
      text: oklchToHex(0.18, cBase * 0.07, H),
      textMuted: oklchToHex(0.46, cBase * 0.09, H),
      accent: oklchToHex(0.51, cBase * 0.98, H),
      accentStrong: oklchToHex(0.41, cBase * 1.05, H),
      accentSoft: oklchToHex(0.915, cBase * 0.26, H),
      grid: [
        oklchToHex(0.932, cBase * 0.055, H),
        oklchToHex(0.835, cBase * 0.38, H),
        oklchToHex(0.71, cBase * 0.68, H),
        oklchToHex(0.57, cBase * 0.90, H),
        oklchToHex(0.43, cBase * 0.96, H)
      ],
      // 7-step light ramp: 0 = light empty cell -> 6 = deep ink feature
      portrait: [
        oklchToHex(0.965, cBase * 0.04, H),
        oklchToHex(0.88, cBase * 0.18, H),
        oklchToHex(0.78, cBase * 0.38, H),
        oklchToHex(0.65, cBase * 0.62, H),
        oklchToHex(0.52, cBase * 0.80, H),
        oklchToHex(0.38, cBase * 0.82, H),
        oklchToHex(0.22, cBase * 0.56, H)
      ]
    };
  }

  // Dark mode
  return {
    mode: "dark",
    accentName: accentInput,
    card: oklchToHex(0.155, cBase * 0.06, H),
    cardSubtle: oklchToHex(0.195, cBase * 0.09, H),
    border: oklchToHex(0.295, cBase * 0.15, H),
    text: oklchToHex(0.945, cBase * 0.04, H),
    textMuted: oklchToHex(0.68, cBase * 0.08, H),
    accent: oklchToHex(0.69, cBase * 0.98, H),
    accentStrong: oklchToHex(0.80, cBase * 0.90, H),
    accentSoft: oklchToHex(0.25, cBase * 0.32, H),
    grid: [
      oklchToHex(0.205, cBase * 0.08, H),
      oklchToHex(0.33, cBase * 0.42, H),
      oklchToHex(0.47, cBase * 0.72, H),
      oklchToHex(0.62, cBase * 0.92, H),
      oklchToHex(0.77, cBase * 0.96, H)
    ],
    // 7-step dark ramp: 0 = dark empty cell -> 6 = bright glowing highlight
    portrait: [
      oklchToHex(0.175, cBase * 0.07, H),
      oklchToHex(0.255, cBase * 0.22, H),
      oklchToHex(0.37, cBase * 0.44, H),
      oklchToHex(0.50, cBase * 0.68, H),
      oklchToHex(0.64, cBase * 0.86, H),
      oklchToHex(0.77, cBase * 0.92, H),
      oklchToHex(0.90, cBase * 0.72, H)
    ]
  };
}
