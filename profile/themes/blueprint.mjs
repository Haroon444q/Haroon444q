import { renderIcon } from "../core/icons.mjs";
import { buildPortraitClassesCss, renderPortrait } from "../core/portrait.mjs";
import { esc, formatNum, r1, REDUCED_MOTION_CSS, shortHash, truncate } from "../core/utils.mjs";

export const DEFAULT_PORTRAIT_EFFECT = "scanlines";

function buildCardCss({ palette, animation = "loop", cycleSeconds = 12, fontCss = "", extraCss = "" }) {
  const dur = Math.max(10, Math.min(16, Number(cycleSeconds) || 12));
  const base =
    `${fontCss}` +
    `text,tspan{font-family:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}` +
    `.c0{fill:${palette.grid[0]}}.c1{fill:${palette.grid[1]}}.c2{fill:${palette.grid[2]}}.c3{fill:${palette.grid[3]}}.c4{fill:${palette.grid[4]}}` +
    `.cad-line{fill:none;stroke:${palette.accent};stroke-width:1.4}` +
    `${extraCss}`;

  if (animation === "none") return `${base}${REDUCED_MOTION_CSS}`;

  if (animation === "subtle") {
    return (
      `${base}` +
      `@keyframes bpPulse{0%,100%{opacity:1}50%{opacity:.5}}` +
      `.a-pulse{animation:bpPulse 3.5s ease-in-out infinite}` +
      `${REDUCED_MOTION_CSS}`
    );
  }

  const delays = Array.from({ length: 8 }, (_, d) => `.d${d}{animation-delay:${(d * 0.08).toFixed(2)}s}`).join("");
  return (
    `${base}` +
    `@keyframes drawLine{0%{stroke-dashoffset:2600}100%{stroke-dashoffset:0}}` +
    `@keyframes drawBar{0%{stroke-dashoffset:420}100%{stroke-dashoffset:0}}` +
    `@keyframes bpFade{0%{opacity:0}100%{opacity:1}}` +
    `@keyframes bpPulse{0%,100%{opacity:1}50%{opacity:.5}}` +
    `.a-draw{stroke-dasharray:2600;stroke-dashoffset:0;animation:drawLine 1.1s ease 1 both}` +
    `.a-mbar{stroke-dasharray:420;stroke-dashoffset:0;animation:drawBar .85s ease 1 both}` +
    `.a-in{opacity:1;animation:bpFade .65s ease 1 both}` +
    `.a-pulse{animation:bpPulse 3.5s ease-in-out infinite}` +
    `${delays}${REDUCED_MOTION_CSS}`
  );
}

function crosshairs(W, H, color) {
  const pts = [
    [14, 14],
    [W - 14, 14],
    [14, H - 14],
    [W - 14, H - 14]
  ];
  return `<g stroke="${color}" stroke-width="1">${pts
    .map(([x, y]) => `<path d="M${x - 5},${y}h10M${x},${y - 5}v10"/>`)
    .join("")}</g>`;
}

function wrapSvg({ width, height, title, palette, animation, cycleSeconds, body, fontCss = "", extraCss = "" }) {
  const css = buildCardCss({ palette, animation, cycleSeconds, fontCss, extraCss });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>${css}</style>
  <defs>
    <pattern id="cadGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24,0L0,0L0,24" fill="none" stroke="${palette.border}" stroke-width="0.6" opacity="0.45"/>
    </pattern>
  </defs>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="url(#cadGrid)"/>
  <rect x="8" y="8" width="${width - 16}" height="${height - 16}" fill="none" stroke="${palette.border}" stroke-width="1"/>
  ${crosshairs(width, height, palette.accent)}
  ${body}
</svg>`;
}

function sampleBadge({ x, y, palette, isSample }) {
  if (!isSample) return "";
  return `<g><rect x="${x}" y="${y}" width="88" height="19" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.9"/><text x="${x + 44}" y="${y + 13}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${palette.accentStrong}">Sample data</text></g>`;
}

function sheetHeader({ width, fig, title, rightText = "", palette, isSample = false }) {
  const pill = isSample ? sampleBadge({ x: width - 114, y: 17, palette, isSample: true }) : "";
  const rx = isSample ? width - 126 : width - 26;
  return `<rect x="8" y="8" width="${width - 16}" height="36" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><rect x="8" y="8" width="76" height="36" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="1"/><text x="46" y="30" text-anchor="middle" font-size="11" font-weight="600" fill="${palette.accentStrong}">${esc(fig)}</text><text x="98" y="30" font-size="12.5" font-weight="600" fill="${palette.text}">${esc(title)}</text>${rightText ? `<text x="${rx}" y="30" text-anchor="end" font-size="11" fill="${palette.textMuted}">${esc(rightText)}</text>` : ""}${pill}`;
}

export async function buildBlueprintCards({ rootDir, config, data, palette, animation, cycleSeconds }) {
  const user = config.user || {};
  const enabledCards = new Set(config.cards || []);
  const portraitEnabled = config.portrait?.enabled !== false;
  const effect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : DEFAULT_PORTRAIT_EFFECT;

  const cards = [];

  // 1. HEADER (1280 x 420) — CAD drafting sheet + topographic scanlines portrait + title block
  if (enabledCards.has("header")) {
    const W = 1280;
    const H = 420;
    const boxSize = 296;
    const pxX = 42;
    const pxY = 66;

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
        radius: 0,
        animation
      });
      portraitExtraChars = renderedPortrait.extraChars;
      portraitBlock = `<rect x="${pxX - 1}" y="${pxY - 1}" width="${boxSize + 2}" height="${boxSize + 2}" fill="none" stroke="${palette.accent}" stroke-width="1.2" class="a-draw"/><g>${renderedPortrait.markup}</g><text x="${pxX}" y="${pxY - 8}" font-size="10" font-weight="600" fill="${palette.accent}">FIG 01 · ${esc(effect.toUpperCase())} [300x300]</text><text x="${pxX}" y="${pxY + boxSize + 18}" font-size="9.5" fill="${palette.textMuted}">AXIS X:00..48  |  Y:00..36  |  SCALE 1:1</text>`;
    }

    const rx = portraitEnabled ? 386 : 42;
    const rw = W - rx - 34;
    const headerName = (user.headerName || user.username || "BUILDER").toUpperCase();
    const roleStr = truncate(user.role || "", 66);
    const locStr = user.location || "";
    const uname = `@${user.username || "dev"}`;

    const body = `${portraitBlock}<rect x="${rx}" y="42" width="${rw}" height="336" fill="${palette.card}" fill-opacity="0.88" stroke="${palette.accent}" stroke-width="1.2" class="a-draw"/><rect x="${rx}" y="42" width="${rw}" height="34" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><text x="${rx + 16}" y="63" font-size="11" font-weight="600" fill="${palette.accentStrong}">DWG-001 // PROFILE SPECIFICATION SHEET</text><text x="${rx + rw - 16}" y="63" text-anchor="end" font-size="11" fill="${palette.textMuted}">REV A · ${esc(uname)}</text><text class="a-in d1" x="${rx + 24}" y="138" font-size="44" font-weight="600" fill="${palette.text}">${esc(headerName)}</text><line x1="${rx}" y1="164" x2="${rx + rw}" y2="164" stroke="${palette.border}" stroke-width="1"/><text x="${rx + 24}" y="186" font-size="10" font-weight="600" fill="${palette.textMuted}">PRIMARY SPECIFICATION</text><text class="a-in d2" x="${rx + 24}" y="212" font-size="16" font-weight="600" fill="${palette.text}">${esc(roleStr)}</text><line x1="${rx}" y1="234" x2="${rx + rw}" y2="234" stroke="${palette.border}" stroke-width="1"/><text x="${rx + 24}" y="256" font-size="10" font-weight="600" fill="${palette.textMuted}">COORDINATES / ORIGIN</text><text class="a-in d3" x="${rx + 24}" y="278" font-size="13.5" fill="${palette.text}">${esc(locStr)}</text><line x1="${rx}" y1="296" x2="${rx + rw}" y2="296" stroke="${palette.border}" stroke-width="1"/><line x1="${r1(rx + rw / 3)}" y1="296" x2="${r1(rx + rw / 3)}" y2="378" stroke="${palette.border}" stroke-width="1"/><line x1="${r1(rx + (rw * 2) / 3)}" y1="296" x2="${r1(rx + (rw * 2) / 3)}" y2="378" stroke="${palette.border}" stroke-width="1"/><g class="a-in d4"><text x="${rx + 20}" y="318" font-size="10" fill="${palette.textMuted}">ANNUAL OUTPUT</text><text x="${rx + 20}" y="354" font-size="24" font-weight="600" fill="${palette.accent}">${esc(formatNum(data.stats.contributions))}</text><text x="${r1(rx + rw / 3 + 20)}" y="318" font-size="10" fill="${palette.textMuted}">REPOSITORIES</text><text x="${r1(rx + rw / 3 + 20)}" y="354" font-size="24" font-weight="600" fill="${palette.text}">${esc(String(data.stats.repos))}</text><text x="${r1(rx + (rw * 2) / 3 + 20)}" y="318" font-size="10" fill="${palette.textMuted}">MAX RUN</text><text x="${r1(rx + (rw * 2) / 3 + 20)}" y="354" font-size="24" font-weight="600" fill="${palette.text}">${esc(String(data.streak.longest))}d</text></g>`;

    cards.push({
      name: "header",
      title: `${headerName} blueprint sheet`,
      width: W,
      height: H,
      body,
      extraCss: portraitCss,
      extraChars: portraitExtraChars
    });
  }

  // 2. ABOUT (1280) — Revision history table
  if (enabledCards.has("about")) {
    const items = (config.about || []).slice(0, 5);
    const W = 1280;
    const rowH = 42;
    const H = 94 + Math.max(1, items.length) * rowH + 18;

    const rows = items.map((entry, idx) => {
      const yTop = 86 + idx * rowH;
      const cy = yTop + 26;
      const rev = `R${String(items.length - idx).padStart(2, "0")}`;
      const hash = shortHash(`${entry.date}-${entry.message}`);
      return `<line x1="24" y1="${yTop}" x2="${W - 24}" y2="${yTop}" stroke="${palette.border}" stroke-width="1"/><g class="a-in d${idx}"><text x="42" y="${cy}" font-size="12" font-weight="600" fill="${idx === 0 ? palette.accent : palette.textMuted}">${rev}</text><text x="116" y="${cy}" font-size="12" fill="${palette.textMuted}">${esc(entry.date || "")}</text><text x="234" y="${cy}" font-size="13.5" fill="${palette.text}">${esc(truncate(entry.message, 82))}</text><text x="${W - 34}" y="${cy}" text-anchor="end" font-size="11.5" fill="${palette.accent}">${esc(hash)}</text></g>`;
    });

    const body = `${sheetHeader({ width: W, fig: "SEC 02", title: "REVISION HISTORY", rightText: `${items.length} RECORDS`, palette })}<rect x="24" y="56" width="${W - 48}" height="${H - 72}" fill="${palette.card}" fill-opacity="0.82" stroke="${palette.border}" stroke-width="1"/><text x="42" y="76" font-size="10.5" font-weight="600" fill="${palette.textMuted}">REV</text><text x="116" y="76" font-size="10.5" font-weight="600" fill="${palette.textMuted}">DATE</text><text x="234" y="76" font-size="10.5" font-weight="600" fill="${palette.textMuted}">SPECIFICATION NOTE</text><text x="${W - 34}" y="76" text-anchor="end" font-size="10.5" font-weight="600" fill="${palette.textMuted}">HASH</text><line x1="96" y1="56" x2="96" y2="${H - 16}" stroke="${palette.border}" stroke-width="1"/><line x1="214" y1="56" x2="214" y2="${H - 16}" stroke="${palette.border}" stroke-width="1"/>${rows.join("")}`;
    cards.push({ name: "about", title: "Blueprint revision history", width: W, height: H, body });
  }

  // 3. STACK (1280) — Bill of Materials CAD component blocks
  if (enabledCards.has("stack")) {
    const rawStack = (config.stack || []).slice(0, 16);
    const items = rawStack.map((entry) =>
      typeof entry === "string" ? { name: entry, icon: entry } : { name: entry.name, icon: entry.icon || entry.name }
    );
    const cols = 4;
    const rowsCount = Math.max(1, Math.ceil(items.length / cols));
    const W = 1280;
    const startX = 28;
    const gapX = 16;
    const gapY = 12;
    const boxW = Math.floor((W - startX * 2 - gapX * (cols - 1)) / cols);
    const boxH = 54;
    const startY = 60;
    const H = startY + rowsCount * boxH + (rowsCount - 1) * gapY + 24;

    const blocks = items.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const bx = startX + c * (boxW + gapX);
      const by = startY + r * (boxH + gapY);
      const code = `M${String(idx + 1).padStart(2, "0")}`;
      const iconSvg = renderIcon(item.icon, { x: bx + 14, y: by + 17, size: 20, color: palette.accent });
      return `<g class="a-in d${idx & 7}"><rect x="${bx}" y="${by}" width="${boxW}" height="${boxH}" fill="${palette.card}" fill-opacity="0.88" stroke="${palette.border}" stroke-width="1"/><line x1="${bx - 5}" y1="${by + 27}" x2="${bx}" y2="${by + 27}" stroke="${palette.accent}" stroke-width="1.2"/><line x1="${bx + boxW}" y1="${by + 27}" x2="${bx + boxW + 5}" y2="${by + 27}" stroke="${palette.accent}" stroke-width="1.2"/>${iconSvg}<text x="${bx + 46}" y="${by + 31}" font-size="13" font-weight="600" fill="${palette.text}">${esc(truncate(item.name, 18))}</text><text x="${bx + boxW - 12}" y="${by + 31}" text-anchor="end" font-size="10.5" fill="${palette.accent}">${code}</text></g>`;
    });

    const body = `${sheetHeader({ width: W, fig: "SEC 03", title: "BILL OF MATERIALS", rightText: `${items.length} COMPONENTS`, palette })}${blocks.join("")}`;
    cards.push({ name: "stack", title: "Blueprint bill of materials", width: W, height: H, body });
  }

  // 4. STATS (630 x 312) — Dimension measurement bars with stroke-dashoffset
  if (enabledCards.has("stats")) {
    const W = 630;
    const H = 312;
    const s = data.stats;
    const metrics = [
      { label: "COMMITS", value: s.commits },
      { label: "PR MERGES", value: s.prs },
      { label: "ISSUES", value: s.issues },
      { label: "STARS", value: s.stars },
      { label: "REPOS", value: s.repos }
    ];
    const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(1, m.value) + 1)));
    const x0 = 148;
    const maxLen = 364;

    const rows = metrics.map((m, idx) => {
      const y = 84 + idx * 44;
      const ratio = Math.log10(Math.max(1, m.value) + 1) / maxLog;
      const len = Math.max(16, Math.round(ratio * maxLen));
      const xEnd = x0 + len;
      return `<g><text x="28" y="${y + 4}" font-size="11.5" font-weight="600" fill="${palette.textMuted}">${esc(m.label)}</text><line x1="${x0}" y1="${y}" x2="${x0 + maxLen}" y2="${y}" stroke="${palette.border}" stroke-width="1" stroke-dasharray="3 3"/><line x1="${x0}" y1="${y - 7}" x2="${x0}" y2="${y + 7}" stroke="${palette.accent}" stroke-width="1.2"/><line class="a-mbar d${idx}" x1="${x0}" y1="${y}" x2="${xEnd}" y2="${y}" stroke="${palette.accent}" stroke-width="4"/><line x1="${xEnd}" y1="${y - 7}" x2="${xEnd}" y2="${y + 7}" stroke="${palette.accentStrong}" stroke-width="1.4"/><text class="a-in d${idx}" x="${W - 28}" y="${y + 4}" text-anchor="end" font-size="13.5" font-weight="600" fill="${palette.text}">${esc(formatNum(m.value))}</text></g>`;
    });

    const body = `${sheetHeader({ width: W, fig: "FIG 04", title: "TELEMETRY DIMENSIONS", rightText: `${formatNum(s.followers)} FLW`, palette, isSample: data.isSample })}${rows.join("")}`;
    cards.push({ name: "stats", title: "Blueprint telemetry stats", width: W, height: H, body });
  }

  // 5. LANGUAGES (630 x 312) — Concentric radial CAD arc gauge + legend
  if (enabledCards.has("languages")) {
    const W = 630;
    const H = 312;
    const langs = (data.languages || []).slice(0, 5);
    const swatches = [palette.grid[4], palette.grid[3], palette.grid[2], palette.grid[1], palette.accentSoft];
    const cx = 148;
    const cy = 178;

    const arcs = langs.map((l, idx) => {
      const rad = 92 - idx * 16;
      const circ = 2 * Math.PI * rad;
      const dash = Math.max(8, (l.percent / 100) * circ);
      return `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${palette.border}" stroke-width="7" opacity="0.32"/><circle class="a-in d${idx}" cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${swatches[idx]}" stroke-width="7" stroke-dasharray="${r1(dash)} ${r1(circ)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    });

    const legend = langs.map((l, idx) => {
      const ly = 104 + idx * 38;
      return `<g class="a-in d${idx}"><line x1="278" y1="${ly - 4}" x2="298" y2="${ly - 4}" stroke="${swatches[idx]}" stroke-width="4"/><text x="310" y="${ly}" font-size="13" font-weight="600" fill="${palette.text}">${esc(truncate(l.name, 16))}</text><text x="${W - 28}" y="${ly}" text-anchor="end" font-size="13" fill="${palette.textMuted}">${l.percent.toFixed(1)}%</text><line x1="278" y1="${ly + 14}" x2="${W - 28}" y2="${ly + 14}" stroke="${palette.border}" stroke-width="0.8" opacity="0.5"/></g>`;
    });

    const body = `${sheetHeader({ width: W, fig: "FIG 05", title: "COMPOSITION ARCS", palette, isSample: data.isSample })}<path d="M${cx - 104},${cy}h208M${cx},${cy - 104}v208" stroke="${palette.border}" stroke-width="0.8" stroke-dasharray="3 3"/>${arcs.join("")}<circle cx="${cx}" cy="${cy}" r="14" fill="${palette.card}" stroke="${palette.accent}" stroke-width="1"/>${legend.join("")}`;
    cards.push({ name: "languages", title: "Blueprint language composition", width: W, height: H, body });
  }

  // 6. STREAK (1280 x 244) — Coordinate-ruled annual cadence plot
  if (enabledCards.has("streak")) {
    const W = 1280;
    const H = 244;
    const cal = data.calendar || [];
    const weeks = 52;
    const cell = 14;
    const gap = 3.5;
    const gx = 32;
    const gy = 76;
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
        streakCells.push(`<use href="#bc" x="${cx}" y="${cy}" class="a-in d${Math.min(7, Math.floor((i - longestStart) / 4))}"/>`);
      } else {
        lvlBuckets[lvl].push(`<use href="#bc" x="${cx}" y="${cy}"/>`);
      }
    }

    const sideX = 972;
    const specs = [
      { k: "TOTAL", v: String(data.streak.total) },
      { k: "CURRENT", v: `${data.streak.current}d`, hi: true },
      { k: "LONGEST", v: `${data.streak.longest}d` }
    ];
    const specBoxes = specs.map((sp, idx) => {
      const sy = 64 + idx * 54;
      return `<g class="a-in d${idx}"><rect x="${sideX}" y="${sy}" width="276" height="46" fill="${sp.hi ? palette.accentSoft : palette.card}" stroke="${sp.hi ? palette.accent : palette.border}" stroke-width="1"/><text x="${sideX + 14}" y="${sy + 17}" font-size="9.5" font-weight="600" fill="${palette.textMuted}">${esc(sp.k)}</text><text x="${sideX + 14}" y="${sy + 37}" font-size="16" font-weight="600" fill="${sp.hi ? palette.accentStrong : palette.text}">${esc(sp.v)}</text></g>`;
    });

    const body = `<defs><rect id="bc" width="${cell}" height="${cell}"/></defs>${sheetHeader({ width: W, fig: "FIG 06", title: "52-WEEK CADENCE PLOT", rightText: `${data.streak.activeDays} ACTIVE DAYS`, palette, isSample: data.isSample })}<text x="${gx}" y="68" font-size="9.5" fill="${palette.textMuted}">W01</text><text x="480" y="68" font-size="9.5" fill="${palette.textMuted}">W26</text><text x="920" y="68" font-size="9.5" fill="${palette.textMuted}">W52</text>${lvlBuckets.map((items, l) => (items.length ? `<g class="c${l}">${items.join("")}</g>` : "")).join("")}${streakCells.length ? `<g fill="${palette.accentStrong}" stroke="${palette.text}" stroke-width="0.7">${streakCells.join("")}</g>` : ""}<text x="${gx}" y="218" font-size="10.5" fill="${palette.textMuted}">SPAN HIGHLIGHT: LONGEST CONTINUOUS RUN = ${esc(String(data.streak.longest))} DAYS</text>${specBoxes.join("")}`;
    cards.push({ name: "streak", title: "Blueprint streak plot", width: W, height: H, body });
  }

  // 7. PROJECTS (1280 heading + 630 schematic assembly modules)
  if (enabledCards.has("projects")) {
    const projects = (config.projects || []).slice(0, 4);
    cards.push({
      name: "projects-heading",
      title: "Blueprint assemblies header",
      width: 1280,
      height: 54,
      body: `<rect x="8" y="8" width="1264" height="38" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><rect x="8" y="8" width="76" height="38" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="1"/><text x="46" y="31" text-anchor="middle" font-size="11" font-weight="600" fill="${palette.accentStrong}">SEC 07</text><text x="98" y="31" font-size="12.5" font-weight="600" fill="${palette.text}">ASSEMBLY MODULES // FEATURED REPOSITORIES</text><text x="1254" y="31" text-anchor="end" font-size="11" fill="${palette.textMuted}">QTY: ${projects.length}</text>`
    });

    projects.forEach((proj, idx) => {
      const W = 630;
      const H = 168;
      const code = `MOD-0${idx + 1}`;
      const tags = (proj.tags || []).slice(0, 3);
      let tx = 26;
      const tagSvg = tags.map((t) => {
        const tw = Math.max(54, t.length * 7.8 + 18);
        const out = `<rect x="${r1(tx)}" y="118" width="${r1(tw)}" height="22" fill="${palette.card}" stroke="${palette.border}" stroke-width="1" stroke-dasharray="3 2"/><text x="${r1(tx + tw / 2)}" y="132.5" text-anchor="middle" font-size="10.5" font-weight="600" fill="${palette.accentStrong}">${esc(t)}</text>`;
        tx += tw + 8;
        return out;
      });
      const body = `${sheetHeader({ width: W, fig: code, title: truncate(proj.name, 26), rightText: `${proj.language || ""} ->`, palette })}<g class="a-in d${idx}"><text x="26" y="84" font-size="13" fill="${palette.textMuted}">${esc(truncate(proj.description, 66))}</text>${tagSvg.join("")}</g>`;
      cards.push({ name: `project-${idx + 1}`, title: proj.name, width: W, height: H, body });
    });
  }

  // 8. LINKS (305 x 76) — Schematic IO ports
  if (enabledCards.has("links")) {
    const links = (config.links || []).slice(0, 4);
    links.forEach((link, idx) => {
      const W = 305;
      const H = 76;
      const iconSvg = renderIcon(link.icon || link.label, { x: 24, y: 27, size: 22, color: palette.accent });
      const body = `<g class="a-in d${idx}"><rect x="18" y="18" width="34" height="40" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/>${iconSvg}<text x="64" y="34" font-size="9.5" font-weight="600" fill="${palette.accent}">IO-0${idx + 1}</text><text x="64" y="53" font-size="14.5" font-weight="600" fill="${palette.text}">${esc(truncate(link.label, 14))}</text><text x="${W - 22}" y="44" text-anchor="end" font-size="14" font-weight="600" fill="${palette.accent}">-&gt;</text></g>`;
      cards.push({ name: `link-${idx + 1}`, title: link.label, width: W, height: H, body });
    });
  }

  // 9. FOOTER (1280 x 92) — Drafting ruler + title block status
  if (enabledCards.has("footer")) {
    const W = 1280;
    const H = 92;
    const cmd = config.footer?.command || "git push origin main";
    const status = config.footer?.status || "Everything up-to-date";
    const body = `<text x="28" y="36" font-size="12.5" font-weight="600" fill="${palette.text}">CMD // ${esc(cmd)}</text><text x="${W - 28}" y="36" text-anchor="end" font-size="12" fill="${palette.accent}">STATUS: ${esc(status)}</text><line x1="28" y1="60" x2="${W - 28}" y2="60" stroke="${palette.border}" stroke-width="1" stroke-dasharray="4 4"/><line class="a-draw" x1="28" y1="60" x2="${W - 28}" y2="60" stroke="${palette.accent}" stroke-width="2.5"/><path d="M28,53v14M${W - 28},53v14" stroke="${palette.accent}" stroke-width="1.4"/>`;
    cards.push({ name: "footer", title: "Blueprint footer", width: W, height: H, body });
  }

  return cards.map((card) => ({
    ...card,
    fonts: [
      { id: "ibm-plex-mono", weight: 400, text: `${card.title} ${card.body.replace(/<[^>]+>/g, " ")} ${card.extraChars || ""}` },
      { id: "ibm-plex-mono", weight: 600, text: `${card.title} ${card.body.replace(/<[^>]+>/g, " ")}` }
    ],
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
