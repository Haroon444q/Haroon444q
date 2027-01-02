import { renderIcon } from "../core/icons.mjs";
import { buildPortraitClassesCss, renderPortrait } from "../core/portrait.mjs";
import { esc, formatNum, r1, REDUCED_MOTION_CSS, shortHash, truncate } from "../core/utils.mjs";

export const DEFAULT_PORTRAIT_EFFECT = "halftone";

function buildCardCss({ palette, animation = "loop", cycleSeconds = 12, fontCss = "", extraCss = "" }) {
  const dur = Math.max(10, Math.min(16, Number(cycleSeconds) || 12));
  const base =
    `${fontCss}` +
    `text,tspan{font-family:'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}` +
    `.disp{font-family:'Space Grotesk',ui-sans-serif,system-ui,sans-serif;font-weight:700;}` +
    `.c0{fill:${palette.grid[0]}}.c1{fill:${palette.grid[1]}}.c2{fill:${palette.grid[2]}}.c3{fill:${palette.grid[3]}}.c4{fill:${palette.grid[4]}}` +
    `${extraCss}`;

  if (animation === "none") return `${base}${REDUCED_MOTION_CSS}`;

  if (animation === "subtle") {
    return (
      `${base}` +
      `@keyframes softIn{0%,100%{opacity:1}50%{opacity:.78}}` +
      `.a-pulse{animation:softIn 4s ease-in-out infinite}` +
      `${REDUCED_MOTION_CSS}`
    );
  }

  const delays = Array.from({ length: 8 }, (_, d) => `.d${d}{animation-delay:${(d * 0.07).toFixed(2)}s}`).join("");
  return (
    `${base}` +
    `@keyframes edReveal{0%{opacity:0;transform:translateX(-6px)}14%,88%{opacity:1;transform:translateX(0)}95%,100%{opacity:0;transform:translateX(-3px)}}` +
    `@keyframes edBar{0%{opacity:.2;transform:scaleX(0)}18%,88%{opacity:1;transform:scaleX(1)}95%,100%{opacity:.2;transform:scaleX(0)}}` +
    `@keyframes edRule{0%{transform:scaleX(0)}16%,88%{transform:scaleX(1)}95%,100%{transform:scaleX(0)}}` +
    `@keyframes edFade{0%{opacity:.25}16%,88%{opacity:1}95%,100%{opacity:.25}}` +
    `.a-in{animation:edReveal ${dur}s cubic-bezier(.22,1,.36,1) both}` +
    `.a-bar{transform-box:fill-box;transform-origin:left center;animation:edBar ${dur}s cubic-bezier(.22,1,.36,1) both}` +
    `.a-rule{transform-box:fill-box;transform-origin:left center;animation:edRule ${dur}s ease both}` +
    `.a-fade{animation:edFade ${dur}s ease both}` +
    `${delays}${REDUCED_MOTION_CSS}`
  );
}

function wrapSvg({ width, height, title, palette, animation, cycleSeconds, body, fontCss = "", extraCss = "" }) {
  const css = buildCardCss({ palette, animation, cycleSeconds, fontCss, extraCss });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>${css}</style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="4" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${body}
</svg>`;
}

function sampleBadge({ x, y, palette, isSample }) {
  if (!isSample) return "";
  return `<g><rect x="${x}" y="${y}" width="88" height="19" rx="2" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.8"/><text x="${x + 44}" y="${y + 13}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${palette.accentStrong}">Sample data</text></g>`;
}

function swissHeader({ width, index, title, rightText = "", palette, isSample = false }) {
  const pill = isSample ? sampleBadge({ x: width - 120, y: 18, palette, isSample: true }) : "";
  const rx = isSample ? width - 134 : width - 32;
  return `<rect x="1" y="1" width="${width - 2}" height="3" fill="${palette.accent}"/><text x="32" y="33" font-size="11" font-weight="600" fill="${palette.accent}">${esc(index)}</text><text x="60" y="33" class="disp" font-size="15" fill="${palette.text}">${esc(title)}</text>${rightText ? `<text x="${rx}" y="33" text-anchor="end" font-size="11" fill="${palette.textMuted}">${esc(rightText)}</text>` : ""}${pill}<line x1="32" y1="48" x2="${width - 32}" y2="48" stroke="${palette.border}" stroke-width="1"/>`;
}

export async function buildEditorialCards({ rootDir, config, data, palette, animation, cycleSeconds }) {
  const user = config.user || {};
  const enabledCards = new Set(config.cards || []);
  const portraitEnabled = config.portrait?.enabled !== false;
  const effect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : DEFAULT_PORTRAIT_EFFECT;

  const cards = [];

  // 1. HEADER (1280 x 420) — Swiss asymmetric poster split
  if (enabledCards.has("header")) {
    const W = 1280;
    const H = 420;
    const boxSize = 296;
    const pxX = 48;
    const pxY = 50;

    let portraitBlock = "";
    let portraitExtraChars = "";
    let portraitCss = "";
    const plateCaption = `PLATE 01 · ${effect.toUpperCase()}`;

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
        radius: 2,
        animation
      });
      portraitExtraChars = renderedPortrait.extraChars;
      portraitBlock = `<rect x="${pxX - 1}" y="${pxY - 1}" width="${boxSize + 2}" height="${boxSize + 2}" rx="2" fill="none" stroke="${palette.border}" stroke-width="1"/><g>${renderedPortrait.markup}</g><text x="${pxX}" y="${pxY + boxSize + 22}" font-size="10" font-weight="600" fill="${palette.textMuted}">${esc(plateCaption)}</text><line x1="388" y1="36" x2="388" y2="${H - 36}" stroke="${palette.border}" stroke-width="1"/>`;
    }

    const rx = portraitEnabled ? 428 : 48;
    const rw = W - rx - 48;
    const displayName = (user.headerName || user.username || "BUILDER").toUpperCase();
    const nameSize = displayName.length > 14 ? 48 : displayName.length > 10 ? 58 : 66;
    const eyebrow = `DOSSIER 01  ·  @${user.username || "dev"}`;
    const roleStr = truncate(user.role || "", 68);
    const locStr = user.location || "";
    const colW = Math.floor(rw / 3);
    const kpis = [
      { k: "ANNUAL OUTPUT", v: formatNum(data.stats.contributions) },
      { k: "PUBLIC REPOS", v: String(data.stats.repos) },
      { k: "LONGEST STREAK", v: `${data.streak.longest}d` }
    ];
    const kpiMarkup = kpis
      .map((item, idx) => {
        const kx = rx + idx * colW;
        const div = idx > 0 ? `<line x1="${kx}" y1="306" x2="${kx}" y2="372" stroke="${palette.border}" stroke-width="1"/>` : "";
        const tx = idx > 0 ? kx + 20 : kx;
        return `${div}<g class="a-in d${idx + 2}"><text x="${tx}" y="324" font-size="10" font-weight="600" fill="${palette.textMuted}">${esc(item.k)}</text><text x="${tx}" y="362" class="disp" font-size="30" fill="${idx === 0 ? palette.accent : palette.text}">${esc(item.v)}</text></g>`;
      })
      .join("");

    const body = `<rect x="1" y="1" width="${W - 2}" height="4" fill="${palette.accent}"/>${portraitBlock}<text class="a-in d0" x="${rx}" y="72" font-size="11.5" font-weight="600" fill="${palette.accent}">${esc(eyebrow)}</text><text class="disp a-in d1" x="${rx}" y="156" font-size="${nameSize}" fill="${palette.text}">${esc(displayName)}</text><rect class="a-rule" x="${rx}" y="182" width="${rw}" height="2" fill="${palette.accent}"/><text class="a-in d2" x="${rx}" y="220" font-size="17" font-weight="600" fill="${palette.text}">${esc(roleStr)}</text><text class="a-in d3" x="${rx}" y="248" font-size="13" fill="${palette.textMuted}">${esc(locStr)}</text><line x1="${rx}" y1="286" x2="${W - 48}" y2="286" stroke="${palette.border}" stroke-width="1"/>${kpiMarkup}`;

    cards.push({
      name: "header",
      title: `${displayName} editorial header`,
      width: W,
      height: H,
      body,
      extraCss: portraitCss,
      fonts: [
        { id: "space-grotesk", weight: 700, text: `${displayName} ${kpis.map((k) => k.v).join(" ")}` },
        { id: "ibm-plex-mono", weight: 400, text: `${locStr} ${portraitExtraChars}` },
        { id: "ibm-plex-mono", weight: 600, text: `${plateCaption} ${eyebrow} ${roleStr} ${kpis.map((k) => k.k).join(" ")}` }
      ]
    });
  }

  // 2. ABOUT (1280) — Editorial timeline table
  if (enabledCards.has("about")) {
    const items = (config.about || []).slice(0, 5);
    const W = 1280;
    const rowH = 48;
    const H = 64 + Math.max(1, items.length) * rowH + 16;
    const mono400 = [];
    const mono600 = ["02", `${items.length} ENTRIES`];

    const rows = items.map((entry, idx) => {
      const yTop = 58 + idx * rowH;
      const cy = yTop + 28;
      const ref = `#${shortHash(`${entry.date}-${entry.message}`)}`;
      const msg = truncate(entry.message, 84);
      const dateStr = entry.date || "";
      mono400.push(msg, ref);
      mono600.push(dateStr);
      const rule = idx > 0 ? `<line x1="32" y1="${yTop}" x2="${W - 32}" y2="${yTop}" stroke="${palette.border}" stroke-width="1"/>` : "";
      return `${rule}<g class="a-in d${idx}"><text x="32" y="${cy}" font-size="12" font-weight="600" fill="${idx === 0 ? palette.accent : palette.textMuted}">${esc(dateStr)}</text><rect x="144" y="${cy - 8}" width="6" height="6" fill="${idx === 0 ? palette.accent : palette.border}"/><text x="172" y="${cy}" font-size="14" fill="${palette.text}">${esc(msg)}</text><text x="${W - 32}" y="${cy}" text-anchor="end" font-size="11.5" fill="${palette.textMuted}">${esc(ref)}</text></g>`;
    });

    const body = `${swissHeader({ width: W, index: "02", title: "LOG & CURRENT FOCUS", rightText: `${items.length} ENTRIES`, palette })}${rows.join("")}`;
    cards.push({
      name: "about",
      title: "About editorial log",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "space-grotesk", weight: 700, text: "LOG & CURRENT FOCUS" },
        { id: "ibm-plex-mono", weight: 400, text: mono400.join(" ") },
        { id: "ibm-plex-mono", weight: 600, text: mono600.join(" ") }
      ]
    });
  }

  // 3. STACK (1280) — 4-column Swiss typographic index table
  if (enabledCards.has("stack")) {
    const rawStack = (config.stack || []).slice(0, 16);
    const items = rawStack.map((entry) =>
      typeof entry === "string" ? { name: entry, icon: entry } : { name: entry.name, icon: entry.icon || entry.name }
    );
    const cols = 4;
    const rowsCount = Math.max(1, Math.ceil(items.length / cols));
    const W = 1280;
    const padX = 32;
    const colW = (W - padX * 2) / cols;
    const rowH = 54;
    const startY = 58;
    const H = startY + rowsCount * rowH + 22;

    const mono400 = [];
    const mono600 = ["03", `${items.length} INSTRUMENTS`];
    const gridLines = [];
    for (let c = 1; c < cols; c += 1) {
      const lx = r1(padX + c * colW);
      gridLines.push(`<line x1="${lx}" y1="${startY}" x2="${lx}" y2="${startY + rowsCount * rowH}" stroke="${palette.border}" stroke-width="1"/>`);
    }
    for (let r = 1; r < rowsCount; r += 1) {
      const ly = startY + r * rowH;
      gridLines.push(`<line x1="${padX}" y1="${ly}" x2="${W - padX}" y2="${ly}" stroke="${palette.border}" stroke-width="1"/>`);
    }

    const cells = items.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cx = padX + c * colW;
      const cy = startY + r * rowH;
      const num = String(idx + 1).padStart(2, "0");
      const label = truncate(item.name, 18);
      mono400.push(num);
      mono600.push(label);
      const iconSvg = renderIcon(item.icon, { x: r1(cx + 16), y: r1(cy + 16), size: 20, color: palette.accent });
      return `<g class="a-in d${idx & 7}">${iconSvg}<text x="${r1(cx + 48)}" y="${cy + 31}" font-size="13.5" font-weight="600" fill="${palette.text}">${esc(label)}</text><text x="${r1(cx + colW - 16)}" y="${cy + 31}" text-anchor="end" font-size="11" fill="${palette.textMuted}">${num}</text></g>`;
    });

    const body = `${swissHeader({ width: W, index: "03", title: "INSTRUMENTS & STACK", rightText: `${items.length} INSTRUMENTS`, palette })}${gridLines.join("")}${cells.join("")}`;
    cards.push({
      name: "stack",
      title: "Tech stack editorial index",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "space-grotesk", weight: 700, text: "INSTRUMENTS & STACK" },
        { id: "ibm-plex-mono", weight: 400, text: mono400.join(" ") },
        { id: "ibm-plex-mono", weight: 600, text: mono600.join(" ") }
      ]
    });
  }

  // 4. STATS (630 x 312) — Crisp horizontal typographic bar chart + tabular numbers
  if (enabledCards.has("stats")) {
    const W = 630;
    const H = 312;
    const s = data.stats;
    const metrics = [
      { label: "COMMITS", value: s.commits },
      { label: "PULL REQUESTS", value: s.prs },
      { label: "ISSUES", value: s.issues },
      { label: "STARS EARNED", value: s.stars },
      { label: "PUBLIC REPOS", value: s.repos }
    ];
    const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(1, m.value) + 1)));
    const barX = 168;
    const barMaxW = 354;
    const mono400 = [];
    const mono600 = ["04", `${formatNum(s.followers)} FOLLOWERS`, data.isSample ? "Sample data" : ""];

    const rows = metrics.map((m, idx) => {
      const y = 84 + idx * 43;
      const ratio = Math.log10(Math.max(1, m.value) + 1) / maxLog;
      const bw = Math.max(8, Math.round(ratio * barMaxW));
      const valStr = formatNum(m.value);
      mono400.push(m.label);
      mono600.push(valStr);
      const rule = idx > 0 ? `<line x1="32" y1="${y - 22}" x2="${W - 32}" y2="${y - 22}" stroke="${palette.border}" stroke-width="1" opacity="0.55"/>` : "";
      return `${rule}<g><text x="32" y="${y + 2}" font-size="11" fill="${palette.textMuted}">${esc(m.label)}</text><rect x="${barX}" y="${y - 9}" width="${barMaxW}" height="12" rx="1.5" fill="${palette.grid[0]}"/><rect class="a-bar d${idx}" x="${barX}" y="${y - 9}" width="${bw}" height="12" rx="1.5" fill="${idx === 0 ? palette.accent : palette.grid[3]}"/><text class="a-in d${idx}" x="${W - 32}" y="${y + 2}" text-anchor="end" font-size="13.5" font-weight="600" fill="${palette.text}">${esc(valStr)}</text></g>`;
    });

    const body = `${swissHeader({ width: W, index: "04", title: "ACTIVITY METRICS", rightText: `${formatNum(s.followers)} FOLLOWERS`, palette, isSample: data.isSample })}${rows.join("")}`;
    cards.push({
      name: "stats",
      title: "GitHub stats editorial chart",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "space-grotesk", weight: 700, text: "ACTIVITY METRICS" },
        { id: "ibm-plex-mono", weight: 400, text: mono400.join(" ") },
        { id: "ibm-plex-mono", weight: 600, text: mono600.join(" ") }
      ]
    });
  }

  // 5. LANGUAGES (630 x 312) — Segmented proportion ribbon + hairline tabular table
  if (enabledCards.has("languages")) {
    const W = 630;
    const H = 312;
    const langs = (data.languages || []).slice(0, 5);
    const sumPct = langs.reduce((a, b) => a + b.percent, 0) || 1;
    const swatches = [palette.grid[4], palette.grid[3], palette.grid[2], palette.grid[1], palette.accentSoft];
    const ribbonX = 32;
    const ribbonW = W - 64;
    let curX = ribbonX;
    const segments = langs.map((l, idx) => {
      const segW = idx === langs.length - 1 ? Math.max(4, ribbonX + ribbonW - curX) : Math.max(4, Math.round((l.percent / sumPct) * ribbonW) - 2);
      const out = `<rect class="a-bar d${idx}" x="${r1(curX)}" y="72" width="${r1(segW)}" height="16" rx="1.5" fill="${swatches[idx]}"/>`;
      curX += segW + 2;
      return out;
    });

    const mono400 = [];
    const mono600 = ["05", data.isSample ? "Sample data" : ""];
    const rows = langs.map((l, idx) => {
      const y = 128 + idx * 36;
      const pct = `${l.percent.toFixed(1)}%`;
      const name = truncate(l.name, 20);
      const num = String(idx + 1).padStart(2, "0");
      mono400.push(num, pct);
      mono600.push(name);
      const rule = `<line x1="32" y1="${y - 22}" x2="${W - 32}" y2="${y - 22}" stroke="${palette.border}" stroke-width="1" opacity="0.6"/>`;
      return `${rule}<g class="a-in d${idx}"><text x="32" y="${y}" font-size="11" fill="${palette.textMuted}">${num}</text><rect x="64" y="${y - 10}" width="10" height="10" rx="1.5" fill="${swatches[idx]}"/><text x="86" y="${y}" font-size="13.5" font-weight="600" fill="${palette.text}">${esc(name)}</text><text x="${W - 32}" y="${y}" text-anchor="end" font-size="13" fill="${palette.textMuted}">${esc(pct)}</text></g>`;
    });

    const body = `${swissHeader({ width: W, index: "05", title: "LANGUAGE SHARE", palette, isSample: data.isSample })}${segments.join("")}${rows.join("")}`;
    cards.push({
      name: "languages",
      title: "Top languages editorial breakdown",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "space-grotesk", weight: 700, text: "LANGUAGE SHARE" },
        { id: "ibm-plex-mono", weight: 400, text: mono400.join(" ") },
        { id: "ibm-plex-mono", weight: 600, text: mono600.join(" ") }
      ]
    });
  }

  // 6. STREAK (1280 x 244) — Editorial KPI header strip + clean cadence bar
  if (enabledCards.has("streak")) {
    const W = 1280;
    const H = 244;
    const cal = data.calendar || [];
    const weeks = 52;
    const cell = 13;
    const gap = 3.2;
    const gx = 32;
    const gy = 112;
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
        streakCells.push(`<use href="#ec" x="${cx}" y="${cy}" class="a-fade d${Math.min(7, Math.floor((i - longestStart) / 4))}"/>`);
      } else {
        lvlBuckets[lvl].push(`<use href="#ec" x="${cx}" y="${cy}"/>`);
      }
    }

    const kpis = [
      { k: "TOTAL", v: String(data.streak.total) },
      { k: "CURRENT", v: `${data.streak.current}d`, hi: true },
      { k: "LONGEST", v: `${data.streak.longest}d` }
    ];
    const kpiBlocks = kpis
      .map((st, idx) => {
        const kx = 924 + idx * 112;
        const div = idx > 0 ? `<line x1="${kx - 14}" y1="112" x2="${kx - 14}" y2="218" stroke="${palette.border}" stroke-width="1"/>` : "";
        return `${div}<g class="a-in d${idx}"><text x="${kx}" y="132" font-size="10" font-weight="600" fill="${palette.textMuted}">${esc(st.k)}</text><text x="${kx}" y="172" class="disp" font-size="30" fill="${st.hi ? palette.accent : palette.text}">${esc(st.v)}</text></g>`;
      })
      .join("");

    const activeLabel = `${data.streak.activeDays} ACTIVE DAYS / 52 WEEKS`;
    const body = `<defs><rect id="ec" width="${cell}" height="${cell}" rx="1.5"/></defs>${swissHeader({ width: W, index: "06", title: "CADENCE & STREAK", rightText: activeLabel, palette, isSample: data.isSample })}<text x="32" y="88" font-size="11" fill="${palette.textMuted}">Highlighted span indicates longest unbroken run (${esc(String(data.streak.longest))} days)</text>${lvlBuckets.map((items, l) => (items.length ? `<g class="c${l}">${items.join("")}</g>` : "")).join("")}${streakCells.length ? `<g fill="${palette.accentStrong}">${streakCells.join("")}</g>` : ""}<line x1="900" y1="64" x2="900" y2="226" stroke="${palette.border}" stroke-width="1"/>${kpiBlocks}`;

    cards.push({
      name: "streak",
      title: "Contribution cadence",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "space-grotesk", weight: 700, text: `CADENCE & STREAK ${kpis.map((k) => k.v).join(" ")}` },
        { id: "ibm-plex-mono", weight: 400, text: `${activeLabel} Highlighted span indicates longest unbroken run (${data.streak.longest} days)` },
        { id: "ibm-plex-mono", weight: 600, text: `06 ${kpis.map((k) => k.k).join(" ")} ${data.isSample ? "Sample data" : ""}` }
      ]
    });
  }

  // 7. PROJECTS (1280 heading + 630 numbered editorial cards)
  if (enabledCards.has("projects")) {
    const projects = (config.projects || []).slice(0, 4);
    const countLabel = `${projects.length} SELECTED WORKS`;
    cards.push({
      name: "projects-heading",
      title: "Selected works",
      width: 1280,
      height: 54,
      body: `<rect x="1" y="1" width="1278" height="3" fill="${palette.accent}"/><text x="32" y="34" font-size="11" font-weight="600" fill="${palette.accent}">07</text><text x="60" y="34" class="disp" font-size="15" fill="${palette.text}">SELECTED WORKS</text><text x="1248" y="34" text-anchor="end" font-size="11" fill="${palette.textMuted}">${esc(countLabel)}</text>`,
      fonts: [
        { id: "space-grotesk", weight: 700, text: "SELECTED WORKS" },
        { id: "ibm-plex-mono", weight: 400, text: countLabel },
        { id: "ibm-plex-mono", weight: 600, text: "07" }
      ]
    });

    projects.forEach((proj, idx) => {
      const W = 630;
      const H = 168;
      const num = String(idx + 1).padStart(2, "0");
      const name = truncate(proj.name, 26);
      const desc = truncate(proj.description, 68);
      const lang = `${proj.language || ""} ↗`;
      const tags = (proj.tags || []).slice(0, 3);
      let tx = 32;
      const tagSvg = tags.map((t) => {
        const tw = Math.max(52, t.length * 7.8 + 18);
        const out = `<rect x="${r1(tx)}" y="122" width="${r1(tw)}" height="22" rx="2" fill="none" stroke="${palette.border}" stroke-width="1"/><text x="${r1(tx + tw / 2)}" y="136.5" text-anchor="middle" font-size="10.5" fill="${palette.textMuted}">${esc(t)}</text>`;
        tx += tw + 8;
        return out;
      });

      const body = `<rect x="1" y="1" width="${W - 2}" height="3" fill="${palette.accent}"/><g class="a-in d${idx}"><text x="32" y="36" font-size="11" font-weight="600" fill="${palette.accent}">${num}</text><text x="60" y="38" class="disp" font-size="20" fill="${palette.text}">${esc(name)}</text><text x="${W - 32}" y="36" text-anchor="end" font-size="11.5" font-weight="600" fill="${palette.textMuted}">${esc(lang)}</text><line x1="32" y1="56" x2="${W - 32}" y2="56" stroke="${palette.border}" stroke-width="1"/><text x="32" y="88" font-size="13" fill="${palette.textMuted}">${esc(desc)}</text>${tagSvg.join("")}</g>`;
      cards.push({
        name: `project-${idx + 1}`,
        title: proj.name,
        width: W,
        height: H,
        body,
        fonts: [
          { id: "space-grotesk", weight: 700, text: name },
          { id: "ibm-plex-mono", weight: 400, text: `${desc} ${tags.join(" ")}` },
          { id: "ibm-plex-mono", weight: 600, text: `${num} ${lang}` }
        ]
      });
    });
  }

  // 8. LINKS (305 x 76) — Minimal Swiss directory cards
  if (enabledCards.has("links")) {
    const links = (config.links || []).slice(0, 4);
    links.forEach((link, idx) => {
      const W = 305;
      const H = 76;
      const label = truncate(link.label, 16);
      const iconSvg = renderIcon(link.icon || link.label, { x: 24, y: 27, size: 22, color: palette.accent });
      const body = `<rect x="1" y="1" width="${W - 2}" height="3" fill="${palette.accent}"/><g class="a-in d${idx}">${iconSvg}<text x="60" y="43.5" class="disp" font-size="16" fill="${palette.text}">${esc(label)}</text><text x="${W - 24}" y="44" text-anchor="end" font-size="15" font-weight="600" fill="${palette.accent}">↗</text></g>`;
      cards.push({
        name: `link-${idx + 1}`,
        title: link.label,
        width: W,
        height: H,
        body,
        fonts: [
          { id: "space-grotesk", weight: 700, text: label },
          { id: "ibm-plex-mono", weight: 600, text: "↗" }
        ]
      });
    });
  }

  // 9. FOOTER (1280 x 88) — Swiss colophon bar
  if (enabledCards.has("footer")) {
    const W = 1280;
    const H = 88;
    const cmd = config.footer?.command || "git push origin main";
    const status = config.footer?.status || "Everything up-to-date";
    const colophon = "COLOPHON · EDITORIAL";
    const body = `<rect x="32" y="24" width="${W - 64}" height="3" fill="${palette.grid[0]}"/><rect class="a-bar" x="32" y="24" width="${W - 64}" height="3" fill="${palette.accent}"/><text x="32" y="58" font-size="13" font-weight="600" fill="${palette.text}">${esc(cmd)}</text><text x="${W / 2}" y="58" text-anchor="middle" font-size="10.5" fill="${palette.textMuted}">${esc(colophon)}</text><text x="${W - 32}" y="58" text-anchor="end" font-size="12.5" fill="${palette.accent}">${esc(status)}</text>`;
    cards.push({
      name: "footer",
      title: "Editorial colophon",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "ibm-plex-mono", weight: 400, text: `${colophon} ${status}` },
        { id: "ibm-plex-mono", weight: 600, text: cmd }
      ]
    });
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
