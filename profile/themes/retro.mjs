import { renderIcon } from "../core/icons.mjs";
import { buildPortraitClassesCss, renderPortrait } from "../core/portrait.mjs";
import { esc, formatNum, r1, REDUCED_MOTION_CSS, shortHash, truncate } from "../core/utils.mjs";

export const DEFAULT_PORTRAIT_EFFECT = "dither";

function buildCardCss({ palette, animation = "loop", cycleSeconds = 12, fontCss = "", extraCss = "" }) {
  const dur = Math.max(10, Math.min(16, Number(cycleSeconds) || 12));
  const base =
    `${fontCss}` +
    `text,tspan{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}` +
    `.px{font-family:'Silkscreen',ui-monospace,monospace;font-weight:400;}` +
    `.c0{fill:${palette.grid[0]}}.c1{fill:${palette.grid[1]}}.c2{fill:${palette.grid[2]}}.c3{fill:${palette.grid[3]}}.c4{fill:${palette.grid[4]}}` +
    `${extraCss}`;

  if (animation === "none") return `${base}${REDUCED_MOTION_CSS}`;

  if (animation === "subtle") {
    return (
      `${base}` +
      `@keyframes rBlink{0%,50%{opacity:1}51%,100%{opacity:.45}}` +
      `.a-pulse{animation:rBlink 2s steps(2,end) infinite}` +
      `${REDUCED_MOTION_CSS}`
    );
  }

  const delays = Array.from({ length: 8 }, (_, d) => `.d${d}{animation-delay:${(d * 0.08).toFixed(2)}s}`).join("");
  return (
    `${base}` +
    `@keyframes rIn{0%{opacity:0;transform:translateY(4px)}100%{opacity:1;transform:none}}` +
    `@keyframes rBar{0%{transform:scaleX(0)}100%{transform:none}}` +
    `@keyframes rStep{0%{opacity:.2}100%{opacity:1}}` +
    `@keyframes rBlink{0%,50%{opacity:1}51%,100%{opacity:.45}}` +
    `.a-in{opacity:1;animation:rIn .6s steps(4,end) 1 both}` +
    `.a-bar{transform-box:fill-box;transform-origin:left center;animation:rBar .7s steps(4,end) 1 both}` +
    `.a-step{opacity:1;animation:rStep .6s steps(4,end) 1 both}` +
    `.a-pulse{animation:rBlink 2s steps(2,end) infinite}` +
    `${delays}${REDUCED_MOTION_CSS}`
  );
}

/**
 * Brutalist 1-bit card frame with 0px corners, 2px solid border, and 4px solid offset shadow
 * inset cleanly inside the viewBox (0..W, 0..H) so the shadow never clips.
 */
function wrapSvg({ width, height, title, palette, animation, cycleSeconds, body, fontCss = "", extraCss = "" }) {
  const css = buildCardCss({ palette, animation, cycleSeconds, fontCss, extraCss });
  const fw = width - 6;
  const fh = height - 6;
  const shadowColor = palette.mode === "light" ? palette.text : palette.border;
  const borderColor = palette.mode === "light" ? palette.text : palette.accent;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>${css}</style>
  <rect x="5" y="5" width="${fw}" height="${fh}" fill="${shadowColor}"/>
  <rect x="1" y="1" width="${fw}" height="${fh}" fill="${palette.card}" stroke="${borderColor}" stroke-width="2"/>
  ${body}
</svg>`;
}

function sampleBadge({ x, y, palette, isSample }) {
  if (!isSample) return "";
  return `<g><rect x="${x}" y="${y}" width="88" height="20" fill="${palette.card}" stroke="${palette.accent}" stroke-width="1.5"/><text x="${x + 44}" y="${y + 13.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${palette.accentStrong}">Sample data</text></g>`;
}

function retroBar({ width, title, rightText = "", palette, isSample = false }) {
  const fw = width - 6;
  const pill = isSample ? sampleBadge({ x: fw - 104, y: 11, palette, isSample: true }) : "";
  const rx = isSample ? fw - 116 : fw - 18;
  const borderColor = palette.mode === "light" ? palette.text : palette.accent;
  return `<rect x="2" y="2" width="${fw - 2}" height="38" fill="${palette.accent}"/><line x1="1" y1="40" x2="${fw + 1}" y2="40" stroke="${borderColor}" stroke-width="2"/><rect x="14" y="13" width="12" height="12" fill="${palette.card}"/><text x="36" y="26" class="px" font-size="14" fill="${palette.card}">${esc(title)}</text>${rightText ? `<text x="${rx}" y="25" text-anchor="end" font-size="11.5" font-weight="700" fill="${palette.card}">${esc(rightText)}</text>` : ""}${pill}`;
}

export async function buildRetroCards({ rootDir, config, data, palette, animation, cycleSeconds }) {
  const user = config.user || {};
  const enabledCards = new Set(config.cards || []);
  const portraitEnabled = config.portrait?.enabled !== false;
  const effect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : DEFAULT_PORTRAIT_EFFECT;

  const cards = [];
  const borderColor = palette.mode === "light" ? palette.text : palette.accent;
  const shadowColor = palette.mode === "light" ? palette.text : palette.border;

  // 1. HEADER (1280 x 420) — 1-bit hardware cartridge + dithered portrait + Silkscreen title
  if (enabledCards.has("header")) {
    const W = 1280;
    const H = 420;
    const boxSize = 296;
    const pxX = 36;
    const pxY = 74;

    let portraitBlock = "";
    let portraitExtraChars = "";
    let portraitCss = "";

    if (portraitEnabled) {
      portraitCss = buildPortraitClassesCss(palette, animation, cycleSeconds, { stepped: true });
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
      portraitBlock = `<rect x="${pxX + 4}" y="${pxY + 4}" width="${boxSize}" height="${boxSize}" fill="${shadowColor}"/><g>${renderedPortrait.markup}</g><rect x="${pxX}" y="${pxY}" width="${boxSize}" height="${boxSize}" fill="none" stroke="${borderColor}" stroke-width="2"/>`;
    }

    const rx = portraitEnabled ? 372 : 36;
    const rw = W - rx - 40;
    const displayName = (user.headerName || user.username || "BUILDER").toUpperCase();
    const nameSize = displayName.length > 14 ? 34 : displayName.length > 10 ? 40 : 48;
    const roleStr = truncate(user.role || "", 62);
    const metaStr = `@${user.username || "dev"}  //  ${user.location || ""}`;
    const barTitle = `SYS://PROFILE [${effect.toUpperCase()}]`;
    const tags = [
      { k: "CONTRIB", v: formatNum(data.stats.contributions) },
      { k: "REPOS", v: String(data.stats.repos) },
      { k: "BEST RUN", v: `${data.streak.longest}D` }
    ];
    const tagBlocks = tags
      .map((t, idx) => {
        const bx = rx + idx * 196;
        return `<g class="a-in d${idx + 2}"><rect x="${bx + 4}" y="294" width="180" height="62" fill="${shadowColor}"/><rect x="${bx}" y="290" width="180" height="62" fill="${idx === 0 ? palette.accentSoft : palette.cardSubtle}" stroke="${borderColor}" stroke-width="2"/><text x="${bx + 14}" y="310" font-size="10.5" font-weight="700" fill="${palette.textMuted}">${esc(t.k)}</text><text x="${bx + 14}" y="339" class="px" font-size="22" fill="${idx === 0 ? palette.accentStrong : palette.text}">${esc(t.v)}</text></g>`;
      })
      .join("");

    const body = `${retroBar({ width: W, title: barTitle, rightText: "1-BIT // READY", palette })}${portraitBlock}<text class="px a-in d0" x="${rx}" y="136" font-size="${nameSize}" fill="${palette.text}">${esc(displayName)}</text><rect x="${rx}" y="156" width="${rw}" height="4" fill="${palette.accent}"/><text class="a-in d1" x="${rx}" y="196" font-size="16.5" font-weight="700" fill="${palette.text}">${esc(roleStr)}</text><rect x="${rx}" y="218" width="${rw}" height="38" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1.5"/><text class="a-in d2" x="${rx + 14}" y="242" font-size="13" fill="${palette.textMuted}">${esc(metaStr)}</text>${tagBlocks}`;

    cards.push({
      name: "header",
      title: `${displayName} retro header`,
      width: W,
      height: H,
      body,
      extraCss: portraitCss,
      fonts: [
        { id: "silkscreen", weight: 400, text: `${barTitle} ${displayName} ${tags.map((t) => t.v).join(" ")}` },
        { id: "jetbrains-mono", weight: 400, text: `${metaStr} ${portraitExtraChars}` },
        { id: "jetbrains-mono", weight: 700, text: `1-BIT // READY ${roleStr} ${tags.map((t) => t.k).join(" ")}` }
      ]
    });
  }

  // 2. ABOUT (1280) — Patch / Quest Log
  if (enabledCards.has("about")) {
    const items = (config.about || []).slice(0, 5);
    const W = 1280;
    const rowH = 44;
    const H = 64 + Math.max(1, items.length) * rowH + 20;
    const silkText = ["CHANGELOG.EXE"];
    const jb400 = [];
    const jb700 = [`${items.length} LOGS`];

    const rows = items.map((entry, idx) => {
      const cy = 76 + idx * rowH;
      const ver = `v1.${items.length - idx}`;
      const msg = truncate(entry.message, 80);
      const dt = entry.date || "";
      const h = shortHash(`${dt}-${msg}`);
      silkText.push(ver);
      jb400.push(msg, dt);
      jb700.push(h);
      const rule = idx > 0 ? `<line x1="24" y1="${cy - 24}" x2="${W - 30}" y2="${cy - 24}" stroke="${palette.border}" stroke-width="1.5"/>` : "";
      return `${rule}<g class="a-in d${idx}"><rect x="24" y="${cy - 14}" width="64" height="22" fill="${idx === 0 ? palette.accent : palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/><text x="56" y="${cy + 1}" text-anchor="middle" class="px" font-size="11" fill="${idx === 0 ? palette.card : palette.text}">${ver}</text><text x="108" y="${cy + 2}" font-size="14" fill="${palette.text}">${esc(msg)}</text><text x="${W - 110}" y="${cy + 2}" text-anchor="end" font-size="12" fill="${palette.textMuted}">${esc(dt)}</text><text x="${W - 30}" y="${cy + 2}" text-anchor="end" font-size="11.5" font-weight="700" fill="${palette.accent}">${esc(h)}</text></g>`;
    });

    const body = `${retroBar({ width: W, title: "CHANGELOG.EXE", rightText: `${items.length} LOGS`, palette })}${rows.join("")}`;
    cards.push({
      name: "about",
      title: "Retro changelog",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: silkText.join(" ") },
        { id: "jetbrains-mono", weight: 400, text: jb400.join(" ") },
        { id: "jetbrains-mono", weight: 700, text: jb700.join(" ") }
      ]
    });
  }

  // 3. STACK (1280) — 8-col inventory tiles with hard offset shadows
  if (enabledCards.has("stack")) {
    const rawStack = (config.stack || []).slice(0, 16);
    const items = rawStack.map((entry) =>
      typeof entry === "string" ? { name: entry, icon: entry } : { name: entry.name, icon: entry.icon || entry.name }
    );
    const cols = 8;
    const rowsCount = Math.max(1, Math.ceil(items.length / cols));
    const W = 1280;
    const tileW = 136;
    const tileH = 74;
    const gapX = 16;
    const gapY = 16;
    const startX = Math.round((W - 6 - (cols * tileW + (cols - 1) * gapX)) / 2);
    const startY = 62;
    const H = startY + rowsCount * tileH + (rowsCount - 1) * gapY + 28;
    const jb700 = [`${items.length} SLOTS`];

    const tiles = items.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const tx = startX + c * (tileW + gapX);
      const ty = startY + r * (tileH + gapY);
      const lbl = truncate(item.name, 13);
      jb700.push(lbl);
      const iconSvg = renderIcon(item.icon, { x: tx + tileW / 2 - 11, y: ty + 13, size: 22, color: palette.accent });
      return `<g class="a-step d${idx & 7}"><rect x="${tx + 3}" y="${ty + 3}" width="${tileW}" height="${tileH}" fill="${shadowColor}"/><rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/>${iconSvg}<text x="${tx + tileW / 2}" y="${ty + 57}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.text}">${esc(lbl)}</text></g>`;
    });

    const body = `${retroBar({ width: W, title: "LOADOUT // STACK", rightText: `${items.length} SLOTS`, palette })}${tiles.join("")}`;
    cards.push({
      name: "stack",
      title: "Retro stack inventory",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: "LOADOUT // STACK" },
        { id: "jetbrains-mono", weight: 700, text: jb700.join(" ") }
      ]
    });
  }

  // 4. STATS (630 x 312) — Arcade segmented HP/XP pixel meters
  if (enabledCards.has("stats")) {
    const W = 630;
    const H = 312;
    const s = data.stats;
    const metrics = [
      { label: "COMMITS", value: s.commits },
      { label: "PRS", value: s.prs },
      { label: "ISSUES", value: s.issues },
      { label: "STARS", value: s.stars },
      { label: "REPOS", value: s.repos }
    ];
    const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(1, m.value) + 1)));
    const segs = 16;
    const segW = 16;
    const segGap = 4;
    const mx0 = 148;
    const jb700 = [`${formatNum(s.followers)} FLW`, data.isSample ? "Sample data" : ""];
    const silk = ["STATS.ROM"];

    const rows = metrics.map((m, idx) => {
      const y = 84 + idx * 44;
      const ratio = Math.log10(Math.max(1, m.value) + 1) / maxLog;
      const lit = m.value > 0 ? Math.max(1, Math.round(ratio * segs)) : 0;
      const valStr = formatNum(m.value);
      jb700.push(m.label);
      silk.push(valStr);
      const blocks = [];
      for (let b = 0; b < segs; b += 1) {
        if (b < lit) {
          blocks.push(`<use href="#rs" x="${mx0 + 4 + b * (segW + segGap)}" y="${y - 12}" class="${b > 11 ? "c4" : "c3"}"/>`);
        }
      }
      return `<g><text x="24" y="${y + 1}" font-size="12" font-weight="700" fill="${palette.text}">${esc(m.label)}</text><rect x="${mx0}" y="${y - 16}" width="${segs * (segW + segGap) + 4}" height="24" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/><g class="a-bar d${idx}">${blocks.join("")}</g><text class="px a-in d${idx}" x="${W - 28}" y="${y + 2}" text-anchor="end" font-size="14" fill="${palette.accentStrong}">${esc(valStr)}</text></g>`;
    });

    const body = `<defs><rect id="rs" width="${segW}" height="16"/></defs>${retroBar({ width: W, title: "STATS.ROM", rightText: `${formatNum(s.followers)} FLW`, palette, isSample: data.isSample })}${rows.join("")}`;
    cards.push({
      name: "stats",
      title: "Retro arcade stats",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: silk.join(" ") },
        { id: "jetbrains-mono", weight: 700, text: jb700.join(" ") }
      ]
    });
  }

  // 5. LANGUAGES (630 x 312) — Pixel stacked bar + arcade scoreboard
  if (enabledCards.has("languages")) {
    const W = 630;
    const H = 312;
    const langs = (data.languages || []).slice(0, 5);
    const sumPct = langs.reduce((a, b) => a + b.percent, 0) || 1;
    const swatches = [palette.grid[4], palette.grid[3], palette.grid[2], palette.grid[1], palette.accentSoft];
    const barW = W - 56;
    let cx = 26;
    const segs = langs.map((l, idx) => {
      const sw = idx === langs.length - 1 ? Math.max(6, 26 + barW - cx) : Math.max(6, Math.round((l.percent / sumPct) * barW));
      const out = `<rect class="a-bar d${idx}" x="${cx}" y="62" width="${sw}" height="22" fill="${swatches[idx]}"/>`;
      cx += sw;
      return out;
    });

    const silk = ["LANGS.DAT"];
    const jb400 = [];
    const jb700 = [data.isSample ? "Sample data" : ""];
    const rows = langs.map((l, idx) => {
      const y = 126 + idx * 36;
      const rank = `0${idx + 1}`;
      const name = truncate(l.name.toUpperCase(), 16);
      const pct = `${l.percent.toFixed(1)}%`;
      silk.push(rank);
      jb700.push(name, pct);
      return `<g class="a-in d${idx}"><text x="26" y="${y}" class="px" font-size="13" fill="${palette.accent}">${rank}</text><rect x="66" y="${y - 12}" width="12" height="12" fill="${swatches[idx]}" stroke="${borderColor}" stroke-width="1"/><text x="90" y="${y}" font-size="13.5" font-weight="700" fill="${palette.text}">${esc(name)}</text><text x="${W - 30}" y="${y}" text-anchor="end" font-size="13.5" font-weight="700" fill="${palette.textMuted}">${esc(pct)}</text></g>`;
    });

    const body = `${retroBar({ width: W, title: "LANGS.DAT", palette, isSample: data.isSample })}<rect x="24" y="60" width="${barW + 4}" height="26" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="2"/>${segs.join("")}${rows.join("")}`;
    cards.push({
      name: "languages",
      title: "Retro language scoreboard",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: silk.join(" ") },
        { id: "jetbrains-mono", weight: 400, text: jb400.join(" ") },
        { id: "jetbrains-mono", weight: 700, text: jb700.join(" ") }
      ]
    });
  }

  // 6. STREAK (1280 x 244) — Hard-square 52-week pixel heatmap + arcade score cartridges
  if (enabledCards.has("streak")) {
    const W = 1280;
    const H = 244;
    const cal = data.calendar || [];
    const weeks = 52;
    const cell = 14;
    const gap = 3.5;
    const gx = 28;
    const gy = 64;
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
        streakCells.push(`<use href="#rc" x="${cx}" y="${cy}" class="a-step d${Math.min(7, Math.floor((i - longestStart) / 4))}"/>`);
      } else {
        lvlBuckets[lvl].push(`<use href="#rc" x="${cx}" y="${cy}"/>`);
      }
    }

    const sideX = 968;
    const scores = [
      { k: "TOTAL", v: String(data.streak.total) },
      { k: "COMBO", v: `${data.streak.current}D`, hi: true },
      { k: "HI-SCORE", v: `${data.streak.longest}D` }
    ];
    const silk = ["STREAK // HI-SCORE", ...scores.map((x) => x.v)];
    const jb700 = [`${data.streak.activeDays} ACTIVE`, ...scores.map((x) => x.k), data.isSample ? "Sample data" : ""];
    const note = `MAX COMBO HIGHLIGHTED (${data.streak.longest} DAYS)`;

    const sideBoxes = scores.map((st, idx) => {
      const sy = 62 + idx * 54;
      return `<g class="a-in d${idx}"><rect x="${sideX + 3}" y="${sy + 3}" width="276" height="44" fill="${shadowColor}"/><rect x="${sideX}" y="${sy}" width="276" height="44" fill="${st.hi ? palette.accentSoft : palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/><text x="${sideX + 12}" y="${sy + 27}" font-size="11" font-weight="700" fill="${palette.textMuted}">${esc(st.k)}</text><text x="${sideX + 262}" y="${sy + 29}" text-anchor="end" class="px" font-size="18" fill="${st.hi ? palette.accentStrong : palette.text}">${esc(st.v)}</text></g>`;
    });

    const body = `<defs><rect id="rc" width="${cell}" height="${cell}"/></defs>${retroBar({ width: W, title: "STREAK // HI-SCORE", rightText: `${data.streak.activeDays} ACTIVE`, palette, isSample: data.isSample })}${lvlBuckets.map((items, l) => (items.length ? `<g class="c${l}">${items.join("")}</g>` : "")).join("")}${streakCells.length ? `<g fill="${palette.accentStrong}" stroke="${borderColor}" stroke-width="0.9">${streakCells.join("")}</g>` : ""}<text x="${gx}" y="214" font-size="11" font-weight="700" fill="${palette.textMuted}">${esc(note)}</text>${sideBoxes.join("")}`;
    cards.push({
      name: "streak",
      title: "Retro streak high-score",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: silk.join(" ") },
        { id: "jetbrains-mono", weight: 700, text: `${jb700.join(" ")} ${note}` }
      ]
    });
  }

  // 7. PROJECTS (1280 heading + 630 cartridge cards)
  if (enabledCards.has("projects")) {
    const projects = (config.projects || []).slice(0, 4);
    const countStr = `${projects.length} CARTS`;
    cards.push({
      name: "projects-heading",
      title: "Retro projects header",
      width: 1280,
      height: 54,
      body: `<rect x="2" y="2" width="1272" height="44" fill="${palette.accent}"/><rect x="16" y="17" width="12" height="12" fill="${palette.card}"/><text x="38" y="30" class="px" font-size="15" fill="${palette.card}">PROJECTS // CARTRIDGES</text><text x="1256" y="29" text-anchor="end" font-size="12" font-weight="700" fill="${palette.card}">${esc(countStr)}</text>`,
      fonts: [
        { id: "silkscreen", weight: 400, text: "PROJECTS // CARTRIDGES" },
        { id: "jetbrains-mono", weight: 700, text: countStr }
      ]
    });

    projects.forEach((proj, idx) => {
      const W = 630;
      const H = 172;
      const title = `0${idx + 1} ${truncate(proj.name.toUpperCase(), 22)}`;
      const lang = `${(proj.language || "").toUpperCase()} >`;
      const desc = truncate(proj.description, 64);
      const tags = (proj.tags || []).slice(0, 3);
      let tx = 24;
      const tagSvg = tags.map((t) => {
        const tw = Math.max(54, t.length * 8 + 18);
        const out = `<rect x="${tx + 2}" y="120" width="${tw}" height="24" fill="${shadowColor}"/><rect x="${tx}" y="118" width="${tw}" height="24" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/><text x="${tx + tw / 2}" y="134" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.accentStrong}">${esc(t)}</text>`;
        tx += tw + 10;
        return out;
      });
      const body = `${retroBar({ width: W, title, rightText: lang, palette })}<g class="a-in d${idx}"><text x="24" y="84" font-size="13" fill="${palette.text}">${esc(desc)}</text>${tagSvg.join("")}</g>`;
      cards.push({
        name: `project-${idx + 1}`,
        title: proj.name,
        width: W,
        height: H,
        body,
        fonts: [
          { id: "silkscreen", weight: 400, text: title },
          { id: "jetbrains-mono", weight: 400, text: desc },
          { id: "jetbrains-mono", weight: 700, text: `${lang} ${tags.join(" ")}` }
        ]
      });
    });
  }

  // 8. LINKS (305 x 76) — Chunky hardware keycaps
  if (enabledCards.has("links")) {
    const links = (config.links || []).slice(0, 4);
    links.forEach((link, idx) => {
      const W = 305;
      const H = 76;
      const lbl = truncate(link.label.toUpperCase(), 13);
      const iconSvg = renderIcon(link.icon || link.label, { x: 22, y: 24, size: 22, color: palette.accent });
      const body = `<g class="a-in d${idx}"><rect x="14" y="16" width="38" height="38" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/>${iconSvg}<text x="66" y="42" class="px" font-size="15" fill="${palette.text}">${esc(lbl)}</text><text x="${W - 24}" y="42" class="px" text-anchor="end" font-size="16" fill="${palette.accent}">&gt;</text></g>`;
      cards.push({
        name: `link-${idx + 1}`,
        title: link.label,
        width: W,
        height: H,
        body,
        fonts: [{ id: "silkscreen", weight: 400, text: `${lbl} >` }]
      });
    });
  }

  // 9. FOOTER (1280 x 92) — Stepped 1-bit pixel loading bar
  if (enabledCards.has("footer")) {
    const W = 1280;
    const H = 92;
    const cmd = config.footer?.command || "git push origin main";
    const status = (config.footer?.status || "Everything up-to-date").toUpperCase();
    const total = 48;
    const sqW = 19;
    const sqGap = 4.6;
    const blocks = [];
    for (let i = 0; i < total; i += 1) {
      const d = Math.min(7, Math.floor((i / total) * 8));
      blocks.push(`<use href="#rf" x="${r1(28 + i * (sqW + sqGap))}" y="52" class="${i > 36 ? "c4" : "c3"} a-step d${d}"/>`);
    }
    const body = `<defs><rect id="rf" width="${sqW}" height="14"/></defs><text x="28" y="32" font-size="13.5" font-weight="700" fill="${palette.text}">&gt; ${esc(cmd)}</text><text x="${W - 30}" y="32" text-anchor="end" class="px" font-size="12" fill="${palette.accent}">${esc(status)}</text><rect x="24" y="48" width="1140" height="22" fill="${palette.cardSubtle}" stroke="${borderColor}" stroke-width="1.5"/>${blocks.join("")}<text x="${W - 30}" y="65" text-anchor="end" class="px" font-size="13" fill="${palette.text}">100%</text>`;
    cards.push({
      name: "footer",
      title: "Retro footer bar",
      width: W,
      height: H,
      body,
      fonts: [
        { id: "silkscreen", weight: 400, text: `${status} 100%` },
        { id: "jetbrains-mono", weight: 700, text: `> ${cmd}` }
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
