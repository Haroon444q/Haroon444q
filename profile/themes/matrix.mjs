import { renderIcon } from "../core/icons.mjs";
import { buildPortraitClassesCss, renderPortrait } from "../core/portrait.mjs";
import { esc, formatNum, r1, REDUCED_MOTION_CSS, shortHash, truncate } from "../core/utils.mjs";

export const DEFAULT_PORTRAIT_EFFECT = "led-squares";

const PIXEL_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["000", "000", "000", "000", "000", "110", "110"],
  "-": ["0000", "0000", "0000", "1111", "0000", "0000", "0000"],
  "_": ["0000", "0000", "0000", "0000", "0000", "0000", "1111"],
  " ": ["000", "000", "000", "000", "000", "000", "000"]
};

function renderPixelName(text, { x, y, maxWidth, animation }) {
  const glyphs = String(text || "DEV")
    .toUpperCase()
    .split("")
    .map((ch) => PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[" "]);

  const totalCols = glyphs.reduce((s, g) => s + g[0].length, 0) + Math.max(0, glyphs.length - 1);
  const step = Math.max(5, Math.min(13, Math.floor(maxWidth / Math.max(1, totalCols))));
  const cell = r1(step * 0.78);

  const groups = new Map();
  let colOffset = 0;
  for (const glyph of glyphs) {
    const gw = glyph[0].length;
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < gw; c += 1) {
        if (glyph[r][c] === "1") {
          const tone = r <= 1 ? "c4" : r >= 5 ? "c2" : "c3";
          const d = animation === "loop" ? Math.min(5, Math.floor(((colOffset + c) / Math.max(1, totalCols)) * 6)) : -1;
          const key = `${tone}:${d}`;
          let list = groups.get(key);
          if (!list) {
            list = [];
            groups.set(key, list);
          }
          list.push(`<use href="#pn" x="${r1(x + (colOffset + c) * step)}" y="${r1(y + r * step)}"/>`);
        }
      }
    }
    colOffset += gw + 1;
  }

  const parts = [];
  for (const [key, list] of groups.entries()) {
    const [tone, d] = key.split(":");
    const cls = Number(d) >= 0 ? `${tone} a-px d${d}` : tone;
    parts.push(`<g class="${cls}">${list.join("")}</g>`);
  }
  return {
    defs: `<rect id="pn" width="${cell}" height="${cell}" rx="1.5"/>`,
    markup: parts.join(""),
    height: 7 * step,
    width: totalCols * step
  };
}

function buildCardCss({ palette, animation = "loop", cycleSeconds = 12, fontCss = "", extraCss = "" }) {
  const dur = Math.max(10, Math.min(16, Number(cycleSeconds) || 12));
  const gridClasses = palette.grid.map((hex, i) => `.c${i}{fill:${hex}}`).join("");
  const base =
    `${fontCss}` +
    `text,tspan{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}` +
    `${gridClasses}` +
    `${extraCss}`;

  if (animation === "none") return `${base}${REDUCED_MOTION_CSS}`;

  if (animation === "subtle") {
    return (
      `${base}` +
      `@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}` +
      `@keyframes sweep{0%{transform:translateX(-240px)}35%,100%{transform:translateX(980px)}}` +
      `.a-pulse{animation:pulse 3.2s ease-in-out infinite}` +
      `.a-sweep{animation:sweep ${dur}s ease-in-out infinite}` +
      `${REDUCED_MOTION_CSS}`
    );
  }

  const delays = Array.from({ length: 8 }, (_, d) => `.d${d}{animation-delay:${(d * 0.08).toFixed(2)}s}`).join("");
  return (
    `${base}` +
    `@keyframes fadeHold{0%{opacity:0;transform:translateY(4px)}15%,88%{opacity:1;transform:translateY(0)}95%,100%{opacity:0;transform:translateY(2px)}}` +
    `@keyframes pxHold{0%{opacity:.15}16%,88%{opacity:1}95%,100%{opacity:.15}}` +
    `@keyframes flipHold{0%{opacity:0;transform:scaleY(.25)}16%,88%{opacity:1;transform:scaleY(1)}95%,100%{opacity:0;transform:scaleY(.25)}}` +
    `@keyframes barHold{0%{opacity:.25;transform:scaleY(.1)}18%,88%{opacity:1;transform:scaleY(1)}95%,100%{opacity:.25;transform:scaleY(.1)}}` +
    `@keyframes lineDraw{0%{stroke-dashoffset:260}18%,88%{stroke-dashoffset:0}95%,100%{stroke-dashoffset:260}}` +
    `@keyframes streakLit{0%{opacity:.25}18%,88%{opacity:1}95%,100%{opacity:.25}}` +
    `@keyframes progStep{0%{opacity:.15}18%,88%{opacity:1}95%,100%{opacity:.15}}` +
    `@keyframes sweep{0%{transform:translateX(-260px);opacity:0}18%{opacity:.55}42%{transform:translateX(960px);opacity:0}100%{transform:translateX(960px);opacity:0}}` +
    `@keyframes pulse{0%,100%{opacity:1}50%{opacity:.38}}` +
    `.a-in{animation:fadeHold ${dur}s ease both}` +
    `.a-px{animation:pxHold ${dur}s ease both}` +
    `.a-flip{transform-box:fill-box;transform-origin:center;animation:flipHold ${dur}s ease both}` +
    `.a-bar{transform-box:fill-box;transform-origin:bottom center;animation:barHold ${dur}s ease both}` +
    `.a-line{stroke-dasharray:260;animation:lineDraw ${dur}s ease both}` +
    `.a-streak{animation:streakLit ${dur}s ease both}` +
    `.a-prog{animation:progStep ${dur}s ease both}` +
    `.a-sweep{animation:sweep ${dur}s ease-in-out infinite}` +
    `.a-pulse{animation:pulse 2.6s ease-in-out infinite}` +
    `${delays}${REDUCED_MOTION_CSS}`
  );
}

function wrapSvg({ width, height, title, palette, animation, cycleSeconds, body, fontCss = "", extraCss = "" }) {
  const css = buildCardCss({ palette, animation, cycleSeconds, fontCss, extraCss });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>${css}</style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${body}
</svg>`;
}

function samplePill({ x, y, palette, isSample }) {
  if (!isSample) return "";
  return `<g><rect x="${x}" y="${y}" width="86" height="20" rx="5" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.9"/><text x="${x + 43}" y="${y + 13.5}" text-anchor="middle" font-size="10" font-weight="700" fill="${palette.accentStrong}">Sample data</text></g>`;
}

function headerBar({ width, title, rightText = "", palette, isSample = false }) {
  const pill = isSample ? samplePill({ x: width - 114, y: 14, palette, isSample: true }) : "";
  const rightX = isSample ? width - 126 : width - 28;
  return `<rect x="1" y="1" width="${width - 2}" height="46" rx="13" fill="${palette.cardSubtle}"/><rect x="1" y="34" width="${width - 2}" height="14" fill="${palette.cardSubtle}"/><line x1="1" y1="48" x2="${width - 1}" y2="48" stroke="${palette.border}" stroke-width="1"/><circle cx="24" cy="24" r="4.5" fill="${palette.accent}" class="a-pulse"/><text x="38" y="28.5" font-size="12.5" font-weight="700" fill="${palette.text}">${esc(title)}</text>${rightText ? `<text x="${rightX}" y="28.5" text-anchor="end" font-size="11.5" fill="${palette.textMuted}">${esc(rightText)}</text>` : ""}${pill}`;
}

export async function buildMatrixCards({ rootDir, config, data, palette, animation, cycleSeconds }) {
  const user = config.user || {};
  const enabledCards = new Set(config.cards || []);
  const portraitEnabled = config.portrait?.enabled !== false;
  const effect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : DEFAULT_PORTRAIT_EFFECT;

  const cards = [];

  // 1. HEADER (1280 x 420)
  if (enabledCards.has("header")) {
    const W = 1280;
    const H = 420;
    const boxSize = 304;
    const pxX = 56;
    const pxY = Math.round((H - boxSize) / 2);

    let portraitBlock = "";
    let portraitExtraChars = "";
    let portraitCss = "";

    if (portraitEnabled) {
      portraitCss = buildPortraitClassesCss(palette, animation, cycleSeconds);
      const renderedPortrait = await renderPortrait({
        rootDir,
        effect,
        portraitConfig: config.portrait || {},
        user,
        palette,
        x: pxX,
        y: pxY,
        boxSize,
        radius: 8,
        animation
      });
      portraitExtraChars = renderedPortrait.extraChars;
      portraitBlock = `<rect x="${pxX - 12}" y="${pxY - 12}" width="${boxSize + 24}" height="${boxSize + 24}" rx="12" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><g>${renderedPortrait.markup}</g>`;
    }

    const panelX = portraitEnabled ? 404 : 56;
    const panelW = portraitEnabled ? 824 : 1168;
    const accentBuckets = [[], [], []];
    for (let i = 0; i < 48; i += 1) {
      const col = (i * 19 + 5) % 48;
      const row = (i * 7 + 2) % 19;
      accentBuckets[i % 3].push(`<use href="#ac" x="${panelX + 12 + col * 17}" y="${64 + row * 16}"/>`);
    }
    const accentCellsMarkup = accentBuckets
      .map((items, i) => `<g class="c${i + 1}" opacity="0.22">${items.join("")}</g>`)
      .join("");

    const headerName = user.headerName || user.username || "BUILDER";
    const pixelName = renderPixelName(headerName, {
      x: panelX + 30,
      y: 112,
      maxWidth: panelW - 60,
      animation
    });

    const roleY = 112 + pixelName.height + 42;
    const metaParts = [user.username ? `@${user.username}` : "", user.location || ""].filter(Boolean);
    const labelStr = `MATRIX // ${effect.toUpperCase()}`;
    const roleStr = truncate(user.role || "", 72);
    const metaStr = metaParts.join("  ·  ");
    const chip1 = `${formatNum(data.stats.contributions)} contrib/yr`;
    const chip2 = `${data.stats.repos} public repos`;
    const chip3 = `${data.streak.longest}d best streak`;

    const body = `<defs><pattern id="bgGrid" width="17" height="16" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="12" height="12" rx="2.2" class="c0" opacity="0.45"/></pattern><rect id="ac" width="12" height="12" rx="2.2"/>${pixelName.defs}<linearGradient id="sw" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${palette.accentStrong}" stop-opacity="0"/><stop offset="50%" stop-color="${palette.accentStrong}" stop-opacity="0.22"/><stop offset="100%" stop-color="${palette.accentStrong}" stop-opacity="0"/></linearGradient><clipPath id="pc"><rect x="${panelX}" y="46" width="${panelW}" height="328" rx="12"/></clipPath></defs><rect x="16" y="16" width="${W - 32}" height="${H - 32}" rx="10" fill="url(#bgGrid)"/>${portraitBlock}<rect x="${panelX}" y="46" width="${panelW}" height="328" rx="12" fill="${palette.card}" fill-opacity="0.90" stroke="${palette.border}" stroke-width="1"/><g clip-path="url(#pc)">${accentCellsMarkup}<rect class="a-sweep" x="${panelX}" y="46" width="220" height="328" fill="url(#sw)"/></g><circle cx="${panelX + 28}" cy="76" r="4.5" fill="${palette.accent}" class="a-pulse"/><text x="${panelX + 42}" y="80.5" font-size="12" font-weight="700" fill="${palette.accent}">${esc(labelStr)}</text><g>${pixelName.markup}</g><text class="a-in" x="${panelX + 30}" y="${roleY}" font-size="18" font-weight="700" fill="${palette.text}">${esc(roleStr)}</text><line x1="${panelX + 30}" y1="${roleY + 22}" x2="${panelX + panelW - 30}" y2="${roleY + 22}" stroke="${palette.border}" stroke-width="1"/><text class="a-in" x="${panelX + 30}" y="${roleY + 48}" font-size="13.5" fill="${palette.textMuted}">${esc(metaStr)}</text><g class="a-in"><rect x="${panelX + 30}" y="314" width="166" height="34" rx="7" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.9"/><text x="${panelX + 113}" y="335.5" text-anchor="middle" font-size="12.5" font-weight="700" fill="${palette.accentStrong}">${esc(chip1)}</text><rect x="${panelX + 208}" y="314" width="144" height="34" rx="7" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><text x="${panelX + 280}" y="335.5" text-anchor="middle" font-size="12.5" fill="${palette.textMuted}">${esc(chip2)}</text><rect x="${panelX + 364}" y="314" width="150" height="34" rx="7" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><text x="${panelX + 439}" y="335.5" text-anchor="middle" font-size="12.5" fill="${palette.textMuted}">${esc(chip3)}</text></g>`;

    cards.push({
      name: "header",
      title: `${headerName} profile header`,
      width: W,
      height: H,
      body,
      extraCss: portraitCss,
      fonts: [
        { id: "jetbrains-mono", weight: 400, text: `${metaStr} ${chip2} ${chip3} ${portraitExtraChars}` },
        { id: "jetbrains-mono", weight: 700, text: `${labelStr} ${roleStr} ${chip1}` }
      ]
    });
  }

  // 2. ABOUT (1280, git log --graph panel)
  if (enabledCards.has("about")) {
    const items = (config.about || []).slice(0, 5);
    const W = 1280;
    const rowH = 44;
    const H = 68 + Math.max(1, items.length) * rowH + 18;
    const railX = 46;

    const rows = items.map((entry, idx) => {
      const cy = 84 + idx * rowH;
      const hash = shortHash(`${entry.date}-${entry.message}`);
      const isHead = idx === 0;
      const msgX = isHead ? 294 : 162;
      const headBadge = isHead
        ? `<rect x="160" y="${cy - 12}" width="122" height="22" rx="5" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.9"/><text x="221" y="${cy + 3}" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.accentStrong}">HEAD -&gt; main</text>`
        : "";
      return `<g class="a-in d${Math.min(7, idx)}"><circle cx="${railX}" cy="${cy}" r="5.5" fill="${isHead ? palette.accentStrong : palette.accent}" stroke="${palette.card}" stroke-width="2"/><text x="74" y="${cy + 4.5}" font-size="13" font-weight="700" fill="${palette.accent}">${esc(hash)}</text>${headBadge}<text x="${msgX}" y="${cy + 4.5}" font-size="14" fill="${palette.text}">${esc(truncate(entry.message, isHead ? 68 : 82))}</text><text x="${W - 32}" y="${cy + 4.5}" text-anchor="end" font-size="12.5" fill="${palette.textMuted}">${esc(entry.date || "")}</text></g>`;
    });

    const body = `${headerBar({ width: W, title: "git log --graph --oneline  ·  about", rightText: `${items.length} commits`, palette })}<line x1="${railX}" y1="70" x2="${railX}" y2="${H - 26}" stroke="${palette.accent}" stroke-width="2" class="a-line"/>${rows.join("")}`;
    cards.push({ name: "about", title: "About git log", width: W, height: H, body });
  }

  // 3. STACK (1280, 8 square tiles per row flipping sequentially)
  if (enabledCards.has("stack")) {
    const rawStack = (config.stack || []).slice(0, 16);
    const items = rawStack.map((entry) =>
      typeof entry === "string" ? { name: entry, icon: entry } : { name: entry.name, icon: entry.icon || entry.name }
    );
    const cols = 8;
    const rowsCount = Math.max(1, Math.ceil(items.length / cols));
    const W = 1280;
    const tileW = 140;
    const tileH = 78;
    const gapX = 14;
    const gapY = 14;
    const startX = Math.round((W - (cols * tileW + (cols - 1) * gapX)) / 2);
    const startY = 72;
    const H = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 26;

    const tiles = items.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const tx = startX + c * (tileW + gapX);
      const ty = startY + r * (tileH + gapY);
      const iconSvg = renderIcon(item.icon, { x: tx + tileW / 2 - 12, y: ty + 14, size: 24, color: palette.accent });
      return `<g class="a-flip d${idx & 7}"><rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" rx="9" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/>${iconSvg}<text x="${tx + tileW / 2}" y="${ty + 60}" text-anchor="middle" font-size="12" font-weight="700" fill="${palette.textMuted}">${esc(truncate(item.name, 14))}</text></g>`;
    });

    const body = `${headerBar({ width: W, title: "ls ~/stack  ·  tools & languages", rightText: `${items.length} tools`, palette })}${tiles.join("")}`;
    cards.push({ name: "stack", title: "Tech stack", width: W, height: H, body });
  }

  // 4. STATS (630 x 312, log-scale stacked block towers)
  if (enabledCards.has("stats")) {
    const W = 630;
    const H = 312;
    const s = data.stats;
    const metrics = [
      { label: "Commits", value: s.commits },
      { label: "PRs", value: s.prs },
      { label: "Issues", value: s.issues },
      { label: "Stars", value: s.stars },
      { label: "Repos", value: s.repos }
    ];
    const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(1, m.value) + 1)));
    const baseY = 254;
    const maxBlocks = 10;
    const blockH = 12;
    const blockGap = 4;
    const colW = 108;
    const startX = 46;

    const towers = metrics.map((m, idx) => {
      const ratio = Math.log10(Math.max(1, m.value) + 1) / maxLog;
      const lit = m.value > 0 ? Math.max(1, Math.round(ratio * maxBlocks)) : 0;
      const bx = startX + idx * colW;
      const segs = [];
      for (let b = 0; b < maxBlocks; b += 1) {
        const by = baseY - b * (blockH + blockGap) - blockH;
        const isLit = b < lit;
        const cls = isLit ? `c${Math.min(4, 1 + Math.floor((b / maxBlocks) * 4))}` : "c0";
        segs.push(`<rect x="${bx + 14}" y="${by}" width="72" height="${blockH}" rx="2.5" class="${cls}"${isLit ? "" : ' opacity="0.42"'}/>`);
      }
      const topY = baseY - lit * (blockH + blockGap) - 10;
      return `<g><text x="${bx + 50}" y="${topY}" text-anchor="middle" font-size="14" font-weight="700" fill="${palette.text}" class="a-in d${idx}">${esc(formatNum(m.value))}</text><g class="a-bar d${idx}">${segs.join("")}</g><text x="${bx + 50}" y="${baseY + 26}" text-anchor="middle" font-size="12" fill="${palette.textMuted}">${esc(m.label)}</text></g>`;
    });

    const body = `${headerBar({ width: W, title: "stats  ·  log-scale towers", rightText: `${formatNum(s.followers)} followers`, palette, isSample: data.isSample })}${towers.join("")}`;
    cards.push({ name: "stats", title: "GitHub stats", width: W, height: H, body });
  }

  // 5. LANGUAGES (630 x 312, 10x10 share grid + legend)
  if (enabledCards.has("languages")) {
    const W = 630;
    const H = 312;
    const langs = (data.languages || []).slice(0, 6);
    const sumPct = langs.reduce((a, b) => a + b.percent, 0) || 1;
    const swatches = [palette.grid[4], palette.grid[3], palette.grid[2], palette.grid[1], palette.accentSoft, palette.border];

    const owners = [];
    langs.forEach((l, idx) => {
      const count = Math.round((l.percent / sumPct) * 100);
      for (let i = 0; i < count && owners.length < 100; i += 1) owners.push(idx);
    });
    while (owners.length < 100) owners.push(Math.max(0, langs.length - 1));

    const gx = 36;
    const gy = 74;
    const cell = 18;
    const gap = 3.2;
    const byOwner = Array.from({ length: swatches.length }, () => []);
    for (let r = 0; r < 10; r += 1) {
      for (let c = 0; c < 10; c += 1) {
        const o = owners[r * 10 + c];
        byOwner[o].push(`<use href="#lc10" x="${r1(gx + c * (cell + gap))}" y="${r1(gy + r * (cell + gap))}"/>`);
      }
    }
    const gridSvg = byOwner
      .map((items, o) => (items.length ? `<g fill="${swatches[o]}" class="a-px d${o & 7}">${items.join("")}</g>` : ""))
      .join("");

    const legendSvg = langs.map((l, idx) => {
      const ly = 94 + idx * 34;
      return `<g class="a-in d${idx}"><rect x="288" y="${ly - 11}" width="14" height="14" rx="3" fill="${swatches[idx] || palette.grid[1]}"/><text x="312" y="${ly + 1}" font-size="14" font-weight="700" fill="${palette.text}">${esc(truncate(l.name, 16))}</text><text x="594" y="${ly + 1}" text-anchor="end" font-size="14" fill="${palette.textMuted}">${l.percent.toFixed(1)}%</text></g>`;
    });

    const body = `<defs><rect id="lc10" width="${cell}" height="${cell}" rx="3"/></defs>${headerBar({ width: W, title: "languages  ·  10x10 share grid", palette, isSample: data.isSample })}${gridSvg}<g>${legendSvg.join("")}</g>`;
    cards.push({ name: "languages", title: "Top languages", width: W, height: H, body });
  }

  // 6. STREAK (1280 x 244, full-year graph with longest streak day-by-day + KPI sidebar)
  if (enabledCards.has("streak")) {
    const W = 1280;
    const H = 244;
    const cal = data.calendar || [];
    const weeks = 52;
    const cell = 14.5;
    const gap = 3.5;
    const gx = 32;
    const gy = 74;
    const { longestStart = -1, longestEnd = -1 } = data.streak || {};

    const lvlBuckets = [[], [], [], [], []];
    const streakCells = [];
    for (let i = 0; i < Math.min(weeks * 7, cal.length); i += 1) {
      const w = Math.floor(i / 7);
      const d = i % 7;
      const lvl = Math.max(0, Math.min(4, cal[i].level ?? 0));
      const inLongest = longestStart >= 0 && i >= longestStart && i <= longestEnd;
      const cx = r1(gx + w * (cell + gap));
      const cy = r1(gy + d * (cell + gap));
      if (inLongest) {
        const dayOrder = i - longestStart;
        streakCells.push(`<use href="#sc" x="${cx}" y="${cy}" class="a-streak d${Math.min(7, Math.floor(dayOrder / 4))}"/>`);
      } else {
        lvlBuckets[lvl].push(`<use href="#sc" x="${cx}" y="${cy}"/>`);
      }
    }
    const gridGroups = lvlBuckets
      .map((items, l) => (items.length ? `<g class="c${l}">${items.join("")}</g>` : ""))
      .join("");
    const streakGroup = streakCells.length
      ? `<g fill="${palette.accentStrong}" stroke="${palette.text}" stroke-width="0.7">${streakCells.join("")}</g>`
      : "";

    const sideX = 994;
    const statsList = [
      { label: "TOTAL CONTRIBUTIONS", value: `${data.streak.total}` },
      { label: "CURRENT STREAK", value: `${data.streak.current} days`, accent: true },
      { label: "LONGEST STREAK", value: `${data.streak.longest} days` }
    ];
    const sideBlocks = statsList.map((st, idx) => {
      const sy = 72 + idx * 52;
      return `<g class="a-in d${idx}"><rect x="${sideX}" y="${sy}" width="254" height="44" rx="8" fill="${st.accent ? palette.accentSoft : palette.cardSubtle}" stroke="${st.accent ? palette.accent : palette.border}" stroke-width="1"/><text x="${sideX + 14}" y="${sy + 17}" font-size="9.5" font-weight="700" fill="${palette.textMuted}">${esc(st.label)}</text><text x="${sideX + 14}" y="${sy + 35}" font-size="15.5" font-weight="700" fill="${st.accent ? palette.accentStrong : palette.text}">${esc(st.value)}</text></g>`;
    });

    const body = `<defs><rect id="sc" width="${cell}" height="${cell}" rx="2.5"/></defs>${headerBar({ width: W, title: "streak  ·  52-week contribution graph", rightText: `${data.streak.activeDays} active days`, palette, isSample: data.isSample })}${gridGroups}${streakGroup}<text x="${gx}" y="220" font-size="11" fill="${palette.textMuted}">Highlighted cells mark the longest consecutive streak (${esc(String(data.streak.longest))} days)</text><g>${sideBlocks.join("")}</g>`;
    cards.push({ name: "streak", title: "Contribution streak", width: W, height: H, body });
  }

  // 7. PROJECTS (slim heading 1280 + clickable 630 cards)
  if (enabledCards.has("projects")) {
    const projects = (config.projects || []).slice(0, 4);
    cards.push({
      name: "projects-heading",
      title: "Featured projects",
      width: 1280,
      height: 54,
      body: `<circle cx="26" cy="27" r="4.5" fill="${palette.accent}" class="a-pulse"/><text x="42" y="32" font-size="13.5" font-weight="700" fill="${palette.text}">ls ~/projects  ·  featured repositories</text><text x="1250" y="32" text-anchor="end" font-size="12" fill="${palette.textMuted}">${projects.length} repos</text>`
    });

    projects.forEach((proj, idx) => {
      const W = 630;
      const H = 164;
      const tags = (proj.tags || []).slice(0, 3);
      let tx = 28;
      const tagSvg = tags.map((t) => {
        const tw = Math.max(54, t.length * 8 + 20);
        const out = `<rect x="${tx}" y="114" width="${tw}" height="24" rx="5" fill="${palette.accentSoft}" stroke="${palette.border}" stroke-width="1"/><text x="${tx + tw / 2}" y="130" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.accentStrong}">${esc(t)}</text>`;
        tx += tw + 8;
        return out;
      });
      const iconSvg = renderIcon("code", { x: 28, y: 24, size: 20, color: palette.accent });
      const body = `<g class="a-in d${idx}">${iconSvg}<text x="58" y="39" font-size="17" font-weight="700" fill="${palette.text}">${esc(truncate(proj.name, 26))}</text><circle cx="${r1(W - 28 - (proj.language || "").length * 8.2 - 22)}" cy="34.5" r="4.2" fill="${palette.accent}"/><text x="${W - 28}" y="39" text-anchor="end" font-size="12.5" font-weight="700" fill="${palette.textMuted}">${esc(proj.language || "")} →</text><line x1="28" y1="56" x2="${W - 28}" y2="56" stroke="${palette.border}" stroke-width="1"/><text x="28" y="84" font-size="13" fill="${palette.textMuted}">${esc(truncate(proj.description, 68))}</text>${tagSvg.join("")}</g>`;
      cards.push({ name: `project-${idx + 1}`, title: proj.name, width: W, height: H, body });
    });
  }

  // 8. LINKS (individual clickable 305 button cards)
  if (enabledCards.has("links")) {
    const links = (config.links || []).slice(0, 4);
    links.forEach((link, idx) => {
      const W = 305;
      const H = 76;
      const iconSvg = renderIcon(link.icon || link.label, { x: 24, y: 26, size: 24, color: palette.accent });
      const body = `<g class="a-in d${idx}"><rect x="14" y="14" width="44" height="48" rx="8" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/>${iconSvg}<text x="74" y="43.5" font-size="15.5" font-weight="700" fill="${palette.text}">${esc(truncate(link.label, 16))}</text><text x="${W - 22}" y="44" text-anchor="end" font-size="16" font-weight="700" fill="${palette.accent}">→</text></g>`;
      cards.push({ name: `link-${idx + 1}`, title: link.label, width: W, height: H, body });
    });
  }

  // 9. FOOTER (1280 x 92, command + animated square progress bar + status text)
  if (enabledCards.has("footer")) {
    const W = 1280;
    const H = 92;
    const cmd = config.footer?.command || "git push origin main";
    const status = config.footer?.status || "Everything up-to-date";
    const totalSquares = 64;
    const sqSize = 14;
    const sqGap = 5.1;
    const startX = 32;
    const bands = new Map();
    for (let i = 0; i < totalSquares; i += 1) {
      const lvl = i > totalSquares - 12 ? 4 : i > totalSquares / 2 ? 3 : 2;
      const d = Math.min(7, Math.floor((i / totalSquares) * 8));
      const key = `${lvl}:${d}`;
      let list = bands.get(key);
      if (!list) {
        list = [];
        bands.set(key, list);
      }
      list.push(`<use href="#fp" x="${r1(startX + i * (sqSize + sqGap))}" y="52"/>`);
    }
    const sqGroups = [];
    for (const [key, list] of bands.entries()) {
      const [lvl, d] = key.split(":");
      sqGroups.push(`<g class="c${lvl} a-prog d${d}">${list.join("")}</g>`);
    }

    const body = `<defs><rect id="fp" width="${sqSize}" height="${sqSize}" rx="2.5"/></defs><text x="32" y="34" font-size="13.5" font-weight="700" fill="${palette.text}"><tspan fill="${palette.accent}">$</tspan> ${esc(cmd)}</text><text x="${W - 32}" y="34" text-anchor="end" font-size="12.5" fill="${palette.textMuted}">${esc(status)}</text>${sqGroups.join("")}`;
    cards.push({ name: "footer", title: "Footer status bar", width: W, height: H, body });
  }

  return cards.map((card) => ({
    ...card,
    render: (fontCss) =>
      wrapSvg({
        width: card.width,
        height: card.height,
        title: card.title,
        palette,
        animation,
        cycleSeconds,
        body: card.body,
        fontCss,
        extraCss: card.extraCss || ""
      })
  }));
}
