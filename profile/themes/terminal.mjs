import { renderIcon } from "../core/icons.mjs";
import { buildPortraitClassesCss, renderPortrait } from "../core/portrait.mjs";
import { esc, formatNum, r1, REDUCED_MOTION_CSS, shortHash, truncate } from "../core/utils.mjs";

export const DEFAULT_PORTRAIT_EFFECT = "braille";

function buildCardCss({ palette, animation = "loop", cycleSeconds = 12, fontCss = "", extraCss = "" }) {
  const dur = Math.max(10, Math.min(16, Number(cycleSeconds) || 12));
  const base =
    `${fontCss}` +
    `text,tspan{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}` +
    `.c0{fill:${palette.grid[0]}}.c1{fill:${palette.grid[1]}}.c2{fill:${palette.grid[2]}}.c3{fill:${palette.grid[3]}}.c4{fill:${palette.grid[4]}}` +
    `${extraCss}`;

  if (animation === "none") return `${base}${REDUCED_MOTION_CSS}`;

  if (animation === "subtle") {
    return (
      `${base}` +
      `@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}` +
      `.a-cur{animation:blink 1.1s steps(1,end) infinite}` +
      `${REDUCED_MOTION_CSS}`
    );
  }

  const delays = Array.from({ length: 8 }, (_, d) => `.d${d}{animation-delay:${(d * 0.08).toFixed(2)}s}`).join("");
  return (
    `${base}` +
    `@keyframes stdout{0%{opacity:0}12%,88%{opacity:1}95%,100%{opacity:0}}` +
    `@keyframes barStep{0%{opacity:.2;transform:scaleX(0)}18%,88%{opacity:1;transform:scaleX(1)}95%,100%{opacity:.2;transform:scaleX(0)}}` +
    `@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}` +
    `.a-line{animation:stdout ${dur}s steps(2,end) both}` +
    `.a-bar{transform-box:fill-box;transform-origin:left center;animation:barStep ${dur}s steps(8,end) both}` +
    `.a-cur{animation:blink 1.05s steps(1,end) infinite}` +
    `${delays}${REDUCED_MOTION_CSS}`
  );
}

function wrapSvg({ width, height, title, palette, animation, cycleSeconds, body, fontCss = "", extraCss = "" }) {
  const css = buildCardCss({ palette, animation, cycleSeconds, fontCss, extraCss });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>${css}</style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="6" fill="${palette.card}" stroke="${palette.border}" stroke-width="1"/>
  ${body}
</svg>`;
}

function sampleBadge({ x, y, palette, isSample }) {
  if (!isSample) return "";
  return `<g><rect x="${x}" y="${y}" width="88" height="19" rx="3" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="0.9"/><text x="${x + 44}" y="${y + 13}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${palette.accentStrong}">Sample data</text></g>`;
}

function tuiBar({ width, cmd, rightText = "", palette, isSample = false }) {
  const pill = isSample ? sampleBadge({ x: width - 110, y: 10.5, palette, isSample: true }) : "";
  const rx = isSample ? width - 122 : width - 20;
  return `<rect x="1" y="1" width="${width - 2}" height="38" rx="5" fill="${palette.cardSubtle}"/><rect x="1" y="28" width="${width - 2}" height="12" fill="${palette.cardSubtle}"/><line x1="1" y1="40" x2="${width - 1}" y2="40" stroke="${palette.border}" stroke-width="1"/><rect x="16" y="14" width="10" height="10" rx="2" fill="${palette.accent}"/><rect x="32" y="14" width="10" height="10" rx="2" fill="${palette.border}"/><rect x="48" y="14" width="10" height="10" rx="2" fill="${palette.border}"/><text x="72" y="24" font-size="12.5" font-weight="700" fill="${palette.text}"><tspan fill="${palette.accent}">$</tspan> ${esc(cmd)}</text>${rightText ? `<text x="${rx}" y="24" text-anchor="end" font-size="11" fill="${palette.textMuted}">${esc(rightText)}</text>` : ""}${pill}`;
}

export async function buildTerminalCards({ rootDir, config, data, palette, animation, cycleSeconds }) {
  const user = config.user || {};
  const enabledCards = new Set(config.cards || []);
  const portraitEnabled = config.portrait?.enabled !== false;
  const effect =
    config.theme?.portraitEffect && config.theme.portraitEffect !== "auto"
      ? config.theme.portraitEffect
      : DEFAULT_PORTRAIT_EFFECT;

  const cards = [];
  const uname = user.username || "dev";

  // 1. HEADER (1280 x 420) — TUI split pane with Braille portrait + $ cat profile.txt
  if (enabledCards.has("header")) {
    const W = 1280;
    const H = 420;
    const boxSize = 304;
    const pxX = 36;
    const pxY = 74;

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
        x: pxX + 8,
        y: pxY + 8,
        boxSize: boxSize - 16,
        radius: 4,
        animation
      });
      portraitExtraChars = renderedPortrait.extraChars;
      portraitBlock = `<rect x="${pxX}" y="${pxY}" width="${boxSize}" height="${boxSize}" rx="4" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><text x="${pxX + 12}" y="${pxY - 8}" font-size="10.5" font-weight="700" fill="${palette.textMuted}">┌─[portrait:${esc(effect)}]─┐</text><g>${renderedPortrait.markup}</g>`;
    }

    const rx = portraitEnabled ? 372 : 36;
    const rw = W - rx - 36;
    const headerName = user.headerName || uname;
    const stdoutLines = [
      { k: "USER", v: `${headerName} (@${uname})`, accent: true },
      { k: "ROLE", v: truncate(user.role || "", 62) },
      { k: "LOC ", v: user.location || "Earth" },
      { k: "YEAR", v: `${formatNum(data.stats.contributions)} contributions · ${data.stats.repos} public repos` },
      { k: "RUN ", v: `${data.streak.current}d active streak · ${data.streak.longest}d longest` }
    ];

    const linesSvg = stdoutLines
      .map((ln, idx) => {
        const y = 148 + idx * 36;
        return `<g class="a-line d${idx + 1}"><text x="${rx + 22}" y="${y}" font-size="13.5" font-weight="700" fill="${palette.accent}">${esc(ln.k)}</text><text x="${rx + 78}" y="${y}" font-size="13.5" fill="${palette.textMuted}">:</text><text x="${rx + 98}" y="${y}" font-size="${ln.accent ? 17 : 14}" font-weight="${ln.accent ? 700 : 400}" fill="${palette.text}">${esc(ln.v)}</text></g>`;
      })
      .join("");

    const promptFull = `${uname}@github:~$ status --ready`;
    const cursorX = rx + 22 + Math.round(promptFull.length * 8.2) + 8;

    const body = `${tuiBar({ width: W, cmd: `whoami && cat ~/profile.txt`, rightText: `[tty0 · ${uname}]`, palette })}${portraitBlock}<rect x="${rx}" y="${pxY}" width="${rw}" height="${boxSize}" rx="4" fill="${palette.cardSubtle}" stroke="${palette.border}" stroke-width="1"/><text x="${rx + 22}" y="106" font-size="13" font-weight="700" fill="${palette.text}" class="a-line d0"><tspan fill="${palette.accent}">${esc(uname)}@github</tspan>:<tspan fill="${palette.textMuted}">~</tspan>$ cat profile.txt</text><line x1="${rx + 22}" y1="120" x2="${rx + rw - 22}" y2="120" stroke="${palette.border}" stroke-width="1" stroke-dasharray="4 4"/>${linesSvg}<g class="a-line d6"><text x="${rx + 22}" y="350" font-size="13.5" font-weight="700" fill="${palette.text}"><tspan fill="${palette.accent}">${esc(uname)}@github</tspan>:<tspan fill="${palette.textMuted}">~</tspan>$ status --ready</text><rect class="a-cur" x="${cursorX}" y="336" width="10" height="17" fill="${palette.accent}"/></g>`;

    cards.push({
      name: "header",
      title: `${headerName} terminal profile`,
      width: W,
      height: H,
      body,
      extraCss: portraitCss,
      extraChars: portraitExtraChars
    });
  }

  // 2. ABOUT (1280) — $ git log stream
  if (enabledCards.has("about")) {
    const items = (config.about || []).slice(0, 5);
    const W = 1280;
    const rowH = 42;
    const H = 64 + Math.max(1, items.length) * rowH + 22;

    const rows = items.map((entry, idx) => {
      const y = 78 + idx * rowH;
      const hash = shortHash(`${entry.date}-${entry.message}`);
      const head = idx === 0 ? " (HEAD -> main)" : "";
      const prefix = idx === items.length - 1 ? "└─" : "├─";
      return `<g class="a-line d${idx}"><text x="28" y="${y}" font-size="13.5" fill="${palette.accent}">${prefix}</text><text x="58" y="${y}" font-size="13" font-weight="700" fill="${palette.accentStrong}">${esc(hash)}</text><text x="136" y="${y}" font-size="13.5" fill="${palette.text}">${esc(truncate(entry.message + head, 82))}</text><text x="${W - 28}" y="${y}" text-anchor="end" font-size="12" fill="${palette.textMuted}">[${esc(entry.date || "")}]</text></g>`;
    });

    const body = `${tuiBar({ width: W, cmd: "git log -n " + items.length + " --oneline", rightText: "branch: main", palette })}${rows.join("")}`;
    cards.push({ name: "about", title: "Terminal git log", width: W, height: H, body });
  }

  // 3. STACK (1280) — $ ls -la ~/stack/ 4-column Unix listing
  if (enabledCards.has("stack")) {
    const rawStack = (config.stack || []).slice(0, 16);
    const items = rawStack.map((entry) =>
      typeof entry === "string" ? { name: entry, icon: entry } : { name: entry.name, icon: entry.icon || entry.name }
    );
    const cols = 4;
    const rowsCount = Math.max(1, Math.ceil(items.length / cols));
    const W = 1280;
    const padX = 28;
    const colW = (W - padX * 2) / cols;
    const rowH = 44;
    const startY = 66;
    const H = startY + rowsCount * rowH + 22;

    const entries = items.map((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const tx = padX + c * colW;
      const ty = startY + r * rowH;
      const iconSvg = renderIcon(item.icon, { x: r1(tx + 28), y: r1(ty + 6), size: 18, color: palette.accent });
      const glyph = r === rowsCount - 1 ? "└─" : "├─";
      return `<g class="a-line d${idx & 7}"><text x="${r1(tx)}" y="${ty + 20}" font-size="13" fill="${palette.border}">${glyph}</text>${iconSvg}<text x="${r1(tx + 54)}" y="${ty + 20}" font-size="13.5" font-weight="700" fill="${palette.text}">${esc(truncate(item.name, 16))}</text><text x="${r1(tx + colW - 18)}" y="${ty + 20}" text-anchor="end" font-size="11" fill="${palette.accent}">[ok]</text></g>`;
    });

    const body = `${tuiBar({ width: W, cmd: "ls -la ~/stack/", rightText: `total ${items.length}`, palette })}${entries.join("")}`;
    cards.push({ name: "stack", title: "Terminal stack listing", width: W, height: H, body });
  }

  // 4. STATS (630 x 312) — $ gh stats --bars segmented ASCII/block meters
  if (enabledCards.has("stats")) {
    const W = 630;
    const H = 312;
    const s = data.stats;
    const metrics = [
      { label: "commits", value: s.commits },
      { label: "prs    ", value: s.prs },
      { label: "issues ", value: s.issues },
      { label: "stars  ", value: s.stars },
      { label: "repos  ", value: s.repos }
    ];
    const maxLog = Math.max(1, ...metrics.map((m) => Math.log10(Math.max(1, m.value) + 1)));
    const blocksTotal = 20;
    const bx0 = 152;
    const bw = 13;
    const bgap = 4;

    const rows = metrics.map((m, idx) => {
      const y = 84 + idx * 44;
      const ratio = Math.log10(Math.max(1, m.value) + 1) / maxLog;
      const lit = m.value > 0 ? Math.max(1, Math.round(ratio * blocksTotal)) : 0;
      const cells = [];
      for (let b = 0; b < blocksTotal; b += 1) {
        const isLit = b < lit;
        cells.push(
          `<use href="#tb" x="${bx0 + b * (bw + bgap)}" y="${y - 12}" class="${isLit ? (b > 14 ? "c4" : "c3") : "c0"}"${isLit ? "" : ' opacity="0.4"'}/>`
        );
      }
      return `<g><text x="24" y="${y}" font-size="13" font-weight="700" fill="${palette.accent}">&gt;</text><text x="44" y="${y}" font-size="13" fill="${palette.textMuted}">${esc(m.label)}</text><text x="136" y="${y}" font-size="13" fill="${palette.border}">[</text><g class="a-bar d${idx}">${cells.join("")}</g><text x="498" y="${y}" font-size="13" fill="${palette.border}">]</text><text class="a-line d${idx}" x="${W - 24}" y="${y}" text-anchor="end" font-size="13.5" font-weight="700" fill="${palette.text}">${esc(formatNum(m.value))}</text></g>`;
    });

    const body = `<defs><rect id="tb" width="${bw}" height="15" rx="1.5"/></defs>${tuiBar({ width: W, cmd: "gh stats --bars", rightText: `${formatNum(s.followers)} flw`, palette, isSample: data.isSample })}${rows.join("")}`;
    cards.push({ name: "stats", title: "Terminal GitHub stats", width: W, height: H, body });
  }

  // 5. LANGUAGES (630 x 312) — $ tokei --languages table
  if (enabledCards.has("languages")) {
    const W = 630;
    const H = 312;
    const langs = (data.languages || []).slice(0, 5);
    const swatches = [palette.grid[4], palette.grid[3], palette.grid[2], palette.grid[1], palette.accentSoft];

    const rows = langs.map((l, idx) => {
      const y = 116 + idx * 38;
      const bw = Math.max(10, Math.round((l.percent / 100) * 280));
      return `<g class="a-line d${idx}"><text x="26" y="${y}" font-size="13" font-weight="700" fill="${palette.text}">${esc(truncate(l.name, 14))}</text><rect x="196" y="${y - 11}" width="280" height="12" rx="1.5" fill="${palette.grid[0]}"/><rect class="a-bar d${idx}" x="196" y="${y - 11}" width="${bw}" height="12" rx="1.5" fill="${swatches[idx]}"/><text x="${W - 26}" y="${y}" text-anchor="end" font-size="13" font-weight="700" fill="${palette.textMuted}">${l.percent.toFixed(1)}%</text></g>`;
    });

    const body = `${tuiBar({ width: W, cmd: "tokei --sort=bytes", palette, isSample: data.isSample })}<text x="26" y="72" font-size="11" font-weight="700" fill="${palette.textMuted}">LANGUAGE</text><text x="196" y="72" font-size="11" font-weight="700" fill="${palette.textMuted}">DISTRIBUTION</text><text x="${W - 26}" y="72" text-anchor="end" font-size="11" font-weight="700" fill="${palette.textMuted}">SHARE</text><line x1="26" y1="84" x2="${W - 26}" y2="84" stroke="${palette.border}" stroke-width="1" stroke-dasharray="4 3"/>${rows.join("")}`;
    cards.push({ name: "languages", title: "Terminal languages table", width: W, height: H, body });
  }

  // 6. STREAK (1280 x 244) — Heatmap + tmux bottom status strip
  if (enabledCards.has("streak")) {
    const W = 1280;
    const H = 244;
    const cal = data.calendar || [];
    const weeks = 52;
    const cell = 14.5;
    const gap = 3.6;
    const gx = 32;
    const gy = 62;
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
        streakCells.push(`<use href="#tc" x="${cx}" y="${cy}" class="a-line d${Math.min(7, Math.floor((i - longestStart) / 4))}"/>`);
      } else {
        lvlBuckets[lvl].push(`<use href="#tc" x="${cx}" y="${cy}"/>`);
      }
    }

    const statusY = 206;
    const body = `<defs><rect id="tc" width="${cell}" height="${cell}" rx="2"/></defs>${tuiBar({ width: W, cmd: "gh contributions --graph --year", rightText: `${data.streak.activeDays} active days`, palette, isSample: data.isSample })}${lvlBuckets.map((items, l) => (items.length ? `<g class="c${l}">${items.join("")}</g>` : "")).join("")}${streakCells.length ? `<g fill="${palette.accentStrong}" stroke="${palette.text}" stroke-width="0.6">${streakCells.join("")}</g>` : ""}<rect x="1" y="${statusY}" width="${W - 2}" height="37" fill="${palette.cardSubtle}"/><line x1="1" y1="${statusY}" x2="${W - 1}" y2="${statusY}" stroke="${palette.border}" stroke-width="1"/><rect x="16" y="${statusY + 8}" width="84" height="21" rx="3" fill="${palette.accent}"/><text x="58" y="${statusY + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="${palette.card}">STREAK</text><text x="118" y="${statusY + 23}" font-size="12.5" fill="${palette.text}">TOTAL: <tspan font-weight="700" fill="${palette.accentStrong}">${esc(String(data.streak.total))}</tspan>  │  CURRENT: <tspan font-weight="700" fill="${palette.accentStrong}">${esc(String(data.streak.current))}d</tspan>  │  LONGEST: <tspan font-weight="700" fill="${palette.accentStrong}">${esc(String(data.streak.longest))}d</tspan></text><text x="${W - 24}" y="${statusY + 23}" text-anchor="end" font-size="11.5" fill="${palette.textMuted}">[52w · highlighted=best]</text>`;
    cards.push({ name: "streak", title: "Terminal contribution streak", width: W, height: H, body });
  }

  // 7. PROJECTS (1280 heading + 630 CLI pane cards)
  if (enabledCards.has("projects")) {
    const projects = (config.projects || []).slice(0, 4);
    cards.push({
      name: "projects-heading",
      title: "Terminal projects header",
      width: 1280,
      height: 54,
      body: `<rect x="1" y="1" width="1278" height="52" rx="5" fill="${palette.cardSubtle}"/><text x="24" y="32" font-size="13.5" font-weight="700" fill="${palette.text}"><tspan fill="${palette.accent}">$</tspan> ls ~/projects/ --featured</text><text x="1256" y="32" text-anchor="end" font-size="12" fill="${palette.textMuted}">[${projects.length} repositories]</text>`
    });

    projects.forEach((proj, idx) => {
      const W = 630;
      const H = 168;
      const tags = (proj.tags || []).slice(0, 3).map((t) => `--${t}`).join("  ");
      const body = `${tuiBar({ width: W, cmd: `open ./${truncate(proj.name, 22)}`, rightText: `[${proj.language || "code"}]`, palette })}<g class="a-line d${idx}"><text x="24" y="76" font-size="13" fill="${palette.textMuted}"><tspan fill="${palette.accent}">#</tspan> ${esc(truncate(proj.description, 64))}</text><text x="24" y="112" font-size="12" font-weight="700" fill="${palette.accentStrong}">${esc(tags)}</text><line x1="24" y1="130" x2="${W - 24}" y2="130" stroke="${palette.border}" stroke-width="1" stroke-dasharray="3 3"/><text x="24" y="152" font-size="11.5" fill="${palette.textMuted}">status: ready</text><text x="${W - 24}" y="152" text-anchor="end" font-size="11.5" font-weight="700" fill="${palette.accent}">[ENTER -&gt;]</text></g>`;
      cards.push({ name: `project-${idx + 1}`, title: proj.name, width: W, height: H, body });
    });
  }

  // 8. LINKS (305 x 76) — CLI command shortcut buttons
  if (enabledCards.has("links")) {
    const links = (config.links || []).slice(0, 4);
    links.forEach((link, idx) => {
      const W = 305;
      const H = 76;
      const iconSvg = renderIcon(link.icon || link.label, { x: 20, y: 26, size: 22, color: palette.accent });
      const body = `<g class="a-line d${idx}">${iconSvg}<text x="54" y="34" font-size="10.5" fill="${palette.textMuted}">$ open</text><text x="54" y="54" font-size="15" font-weight="700" fill="${palette.text}">${esc(truncate(link.label, 14))}</text><text x="${W - 20}" y="44" text-anchor="end" font-size="14" font-weight="700" fill="${palette.accent}">&gt;&gt;</text></g>`;
      cards.push({ name: `link-${idx + 1}`, title: link.label, width: W, height: H, body });
    });
  }

  // 9. FOOTER (1280 x 92) — Command + ASCII progress bar + blinking cursor
  if (enabledCards.has("footer")) {
    const W = 1280;
    const H = 92;
    const cmd = config.footer?.command || "git push origin main";
    const status = config.footer?.status || "Everything up-to-date";
    const body = `<text x="28" y="34" font-size="13.5" font-weight="700" fill="${palette.text}"><tspan fill="${palette.accent}">$</tspan> ${esc(cmd)}</text><text x="${W - 28}" y="34" text-anchor="end" font-size="12.5" fill="${palette.textMuted}">[exit 0] ${esc(status)}</text><rect x="28" y="52" width="1140" height="14" rx="2" fill="${palette.grid[0]}"/><rect class="a-bar" x="28" y="52" width="1140" height="14" rx="2" fill="${palette.accent}"/><text x="1184" y="64" font-size="12.5" font-weight="700" fill="${palette.text}">100%</text><rect class="a-cur" x="1232" y="51" width="9" height="16" fill="${palette.accent}"/>`;
    cards.push({ name: "footer", title: "Terminal footer", width: W, height: H, body });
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
