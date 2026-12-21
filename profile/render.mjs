import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = path.join(ROOT, 'profile');
const CARD_DIR = path.join(PROFILE, 'cards');
const config = JSON.parse(await readFile(path.join(PROFILE, 'config.json'), 'utf8'));
let github = null;
try { github = JSON.parse(await readFile(path.join(PROFILE, 'data/github.json'), 'utf8')); } catch {}
await mkdir(CARD_DIR, { recursive: true });

const themes = {
  dark: {
    bg: '#0A1220', panel: '#101D2E', panel2: '#14243A', border: '#233750',
    text: '#E8F1FC', muted: '#8EA5C0', faint: '#60758D', accent: '#5B91FF',
    cyan: '#42D6D0', mint: '#85E5D6', empty: '#15263B', tile: ['#14243A', '#1B3855', '#24577C', '#2D7DA4', '#38AEBB', '#4DD2CB', '#9AF0DF'],
    line: '#29435E', shadow: '#050A12'
  },
  light: {
    bg: '#F4F8FC', panel: '#FFFFFF', panel2: '#EDF4FA', border: '#DCE7F1',
    text: '#102239', muted: '#60758B', faint: '#8194A8', accent: '#2C63C7',
    cyan: '#008D9A', mint: '#36AFA7', empty: '#E8EFF6', tile: ['#E4EDF7', '#C9DCF0', '#A9C9E9', '#7FADDD', '#5E8ED2', '#326EC0', '#17488C'],
    line: '#CDDAE7', shadow: '#B8C7D6'
  }
};

const esc = (value = '') => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const num = (value) => Number.isFinite(Number(value)) ? Number(value).toLocaleString('en-US') : '—';
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const pct = (v) => `${Math.round(v * 10) / 10}%`;

function base(themeName, width, height, eyebrow, title, body, extra = '') {
  const c = themes[themeName];
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <defs>
    <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.accent}" stop-opacity=".22"/><stop offset="1" stop-color="${c.cyan}" stop-opacity=".02"/></linearGradient>
    <linearGradient id="lineGlow" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.accent}"/><stop offset="1" stop-color="${c.cyan}"/></linearGradient>
    <style>
      text{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .mono{font-family:"JetBrains Mono","SFMono-Regular",Consolas,monospace;letter-spacing:1px}
      .sq{opacity:1;transform-box:fill-box;transform-origin:center;animation:square-cycle 12s cubic-bezier(.2,.7,.2,1) infinite}
      @keyframes square-cycle{0%{opacity:0;transform:scale(.28)} 16%,76%{opacity:1;transform:scale(1)} 84%,88%{opacity:0;transform:scale(.28)} 96%,100%{opacity:1;transform:scale(1)}}
      .sweep{animation:sweep 12s ease-in-out infinite;transform-box:fill-box}
      @keyframes sweep{0%,12%{opacity:0;transform:translateX(-160px)} 24%{opacity:.52} 42%,100%{opacity:0;transform:translateX(560px)}}
      .blink{animation:blink 2.8s steps(2,end) infinite}@keyframes blink{50%{opacity:.25}}
      @media(prefers-reduced-motion:reduce){.sq,.sweep,.blink{animation:none!important;opacity:1!important;transform:none!important}}
    </style>
  </defs>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="24" fill="${c.bg}" stroke="${c.border}" stroke-width="2"/>
  <rect x="2" y="2" width="${width - 4}" height="${Math.min(96, height * .32)}" rx="23" fill="url(#glow)" opacity=".55"/>
  <text x="34" y="34" class="mono" font-size="12" font-weight="700" fill="${c.accent}">${esc(eyebrow)}</text>
  <text x="34" y="64" font-size="21" font-weight="720" fill="${c.text}">${esc(title)}</text>
  <g transform="translate(${width - 104},25)">
    ${[0,1,2,3,4,5,6,7,8].map((i) => `<rect class="sq" x="${(i % 3) * 12}" y="${Math.floor(i / 3) * 12}" width="7" height="7" rx="1.5" fill="${[c.accent,c.cyan,c.line][i % 3]}" opacity="${.35 + (i % 3) * .2}" style="animation-delay:${(i * .12).toFixed(2)}s"/>`).join('')}
  </g>
  ${body}
  ${extra}
</svg>`;
}

function square(x, y, size, fill, delay = 0, rx = 2, opacity = 1) {
  return `<rect class="sq" x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${fill}" opacity="${opacity}" style="animation-delay:${delay.toFixed(2)}s"/>`;
}
function text(x, y, value, size, fill, weight = 500, cls = '') {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" class="${cls}">${esc(value)}</text>`;
}
function tag(x, y, label, c, accent = false) {
  const width = Math.max(62, label.length * 7.2 + 22);
  return `<g><rect x="${x}" y="${y}" width="${width}" height="27" rx="7" fill="${accent ? c.accent : c.panel2}" opacity="${accent ? .16 : 1}" stroke="${accent ? c.accent : c.border}"/><text x="${x + 11}" y="${y + 18}" font-size="10" font-weight="700" letter-spacing=".7" fill="${accent ? c.accent : c.muted}">${esc(label.toUpperCase())}</text></g>`;
}

// A compact PNG decoder keeps this project dependency-free. GitHub serves profile avatars as 8-bit PNGs.
function decodePng(buffer) {
  const signature = Buffer.from([137,80,78,71,13,10,26,10]);
  if (!buffer.subarray(0,8).equals(signature)) throw new Error('Avatar is not a PNG image.');
  let offset = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  let palette = [], transparency = [];
  const idats = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset); offset += 4;
    const type = buffer.toString('ascii', offset, offset + 4); offset += 4;
    const data = buffer.subarray(offset, offset + length); offset += length + 4;
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    if (type === 'PLTE') { for (let i = 0; i < data.length; i += 3) palette.push([data[i], data[i + 1], data[i + 2]]); }
    if (type === 'tRNS') transparency = [...data];
    if (type === 'IDAT') idats.push(data);
    if (type === 'IEND') break;
  }
  if (bitDepth !== 8 || ![0,2,3,4,6].includes(colorType)) throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  if (colorType === 3 && palette.length === 0) throw new Error('Indexed PNG is missing its color palette.');
  const raw = inflateSync(Buffer.concat(idats));
  const stride = width * bpp;
  const pixels = Buffer.alloc(height * stride);
  let p = 0;
  const paeth = (a,b,c) => { const q = a + b - c; const da = Math.abs(q-a), db = Math.abs(q-b), dc = Math.abs(q-c); return da <= db && da <= dc ? a : db <= dc ? b : c; };
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    for (let x = 0; x < stride; x++) {
      const val = raw[p++];
      const left = x >= bpp ? pixels[y * stride + x - bpp] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? pixels[(y - 1) * stride + x - bpp] : 0;
      let decoded = val;
      if (filter === 1) decoded = (val + left) & 255;
      else if (filter === 2) decoded = (val + up) & 255;
      else if (filter === 3) decoded = (val + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) decoded = (val + paeth(left, up, upLeft)) & 255;
      else if (filter !== 0) throw new Error(`Unsupported PNG filter: ${filter}`);
      pixels[y * stride + x] = decoded;
    }
  }
  return { width, height, bpp, colorType, pixels, stride };
}

async function getAvatarGrid() {
  try {
    let avatarBuffer;
    try { avatarBuffer = await readFile(path.join(PROFILE, 'avatar.png')); }
    catch {
      const response = await fetch(config.avatarUrl, { headers: { 'User-Agent': 'haroon-pixel-profile' } });
      if (!response.ok) throw new Error(`Avatar fetch returned ${response.status}`);
      avatarBuffer = Buffer.from(await response.arrayBuffer());
    }
    const png = decodePng(avatarBuffer);
    const size = 40;
    const cells = [];
    const crop = Math.min(png.width, png.height);
    const ox = Math.floor((png.width - crop) / 2);
    const oy = Math.floor((png.height - crop) / 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sx = ox + Math.min(crop - 1, Math.floor((x + .5) * crop / size));
        const sy = oy + Math.min(crop - 1, Math.floor((y + .5) * crop / size));
        const i = sy * png.stride + sx * png.bpp;
        let r, g, b, a = 255;
        if (png.colorType === 6) [r,g,b,a] = png.pixels.subarray(i, i + 4);
        else if (png.colorType === 2) [r,g,b] = png.pixels.subarray(i, i + 3);
        else if (png.colorType === 3) { [r,g,b] = palette[png.pixels[i]] ?? [0,0,0]; a = transparency[png.pixels[i]] ?? 255; }
        else if (png.colorType === 4) { const gray = png.pixels[i]; r = g = b = gray; a = png.pixels[i + 1]; }
        else { const gray = png.pixels[i]; r = g = b = gray; }
        const luma = .2126 * r + .7152 * g + .0722 * b;
        const saturation = Math.max(r,g,b) - Math.min(r,g,b);
        const background = a < 50 || (luma > 238 && saturation < 25);
        cells.push(background ? null : { luma, saturation });
      }
    }
    return cells;
  } catch (error) {
    console.log(`Avatar pixel conversion skipped (${error.message}); using the monogram fallback.`);
    return null;
  }
}

const avatarGrid = await getAvatarGrid();
const glyphs = {
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  N: ['10001','11001','11001','10101','10011','10011','10001']
};

function avatarMarkup(themeName) {
  const c = themes[themeName];
  const pal = c.tile;
  const x0 = 86, y0 = 39, cell = 6.35, gap = 1.32;
  let output = '';
  if (avatarGrid) {
    avatarGrid.forEach((v, i) => {
      if (!v) return;
      const idx = clamp(Math.floor(v.luma / 256 * pal.length), 0, pal.length - 1);
      output += square(x0 + (i % 40) * (cell + gap), y0 + Math.floor(i / 40) * (cell + gap), cell, pal[idx], (i % 40 + Math.floor(i / 40) * .7) / 48, 1.4);
    });
  } else {
    // Monogram fallback: a pixel H framed by a restrained square field.
    const pattern = glyphs.H;
    const sx = 58, sy = 42, size = 22, spacing = 4;
    for (let y = 0; y < pattern.length; y++) for (let x = 0; x < pattern[y].length; x++) {
      if (pattern[y][x] === '1') output += square(x0 + sx + x * (size + spacing), y0 + sy + y * (size + spacing), size, pal[(x + y) % pal.length], (y * 5 + x) / 45, 2);
    }
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      if (((x * 7 + y * 11) % 17) === 0 && !(x >= 12 && x <= 29 && y >= 12 && y <= 29)) output += square(x0 + x * (cell + gap), y0 + y * (cell + gap), cell, pal[(x + y) % 3], (x + y) / 100, 1, .5);
    }
  }
  return output;
}

function namePixels(themeName) {
  const c = themes[themeName];
  const chars = config.name.toUpperCase().split('');
  const cell = 11, gap = 4, charGap = 9, x0 = 460, y0 = 119;
  let xOffset = 0, delay = 0, output = '';
  for (const ch of chars) {
    const pattern = glyphs[ch];
    if (!pattern) { xOffset += 5 * (cell + gap) + charGap; continue; }
    for (let y = 0; y < pattern.length; y++) for (let x = 0; x < pattern[y].length; x++) {
      if (pattern[y][x] === '1') {
        const fill = (x + y) % 4 === 0 ? c.cyan : c.accent;
        output += square(x0 + xOffset + x * (cell + gap), y0 + y * (cell + gap), cell, fill, delay / 150, 2.2);
        delay++;
      }
    }
    xOffset += 5 * (cell + gap) + charGap;
  }
  const maxWidth = xOffset - charGap;
  output += `<rect class="sweep" x="${x0 - 20}" y="${y0 - 18}" width="${maxWidth + 40}" height="${7 * (cell + gap) + 10}" fill="url(#lineGlow)" opacity="0"/>`;
  return output;
}

function makeHeader(themeName) {
  const c = themes[themeName];
  const body = `
    <rect x="60" y="22" width="344" height="326" rx="22" fill="${c.panel}" stroke="${c.border}"/>
    ${avatarMarkup(themeName)}
    <rect x="76" y="29" width="312" height="312" rx="15" fill="none" stroke="${c.line}" stroke-dasharray="3 7" opacity=".5"/>
    ${text(460, 52, `${config.displayName.toUpperCase()}  /  PROFILE SYSTEM`, 11, c.accent, 750, 'mono')}
    ${text(460, 84, 'INFORMATION SYSTEMS  /  AI + SOFTWARE', 12, c.cyan, 750, 'mono')}
    ${namePixels(themeName)}
    ${text(460, 257, config.role, 16, c.text, 650)}
    ${text(460, 282, config.tagline, 14, c.muted, 500)}
    ${tag(460, 312, config.location.toUpperCase(), c, true)}
    ${tag(635, 312, 'LEARN · BUILD · ITERATE', c)}
    <g transform="translate(1004,110)">
      <rect x="0" y="0" width="208" height="162" rx="15" fill="${c.panel}" stroke="${c.border}"/>
      ${text(18, 30, 'CURRENT MODE', 10, c.muted, 700, 'mono')}
      <circle cx="21" cy="59" r="4" fill="${c.cyan}" class="blink"/>
      ${text(35, 63, 'LEARN / BUILD / ITERATE', 11, c.text, 700, 'mono')}
      ${text(18, 96, 'SYSTEMS THINKING', 10, c.muted, 650, 'mono')}
      ${text(18, 119, 'CREATIVE ENGINEERING', 10, c.muted, 650, 'mono')}
      ${text(18, 142, 'AUTOMATION FIRST', 10, c.muted, 650, 'mono')}
    </g>
    ${text(82, 330, 'PIXEL PROFILE / PERSONAL ENGINEERING LOG', 9, c.faint, 600, 'mono')}
  `;
  return base(themeName, 1280, 370, '', '', body);
}

function makeAbout(themeName) {
  const c = themes[themeName];
  const entries = config.about;
  let body = `<path d="M74 105 V228" stroke="${c.line}" stroke-width="2" fill="none"/>`;
  entries.forEach((entry, i) => {
    const y = 112 + i * 36;
    body += `<rect x="68" y="${y - 8}" width="12" height="12" rx="2" fill="${i === 0 ? c.cyan : c.accent}" class="sq" style="animation-delay:${i * .17}s"/>`;
    const shortHash = createHash('sha1').update(`${entry.message}|${entry.detail}|${entry.when}`).digest('hex').slice(0, 7);
    body += text(104, y + 1, shortHash, 11, c.cyan, 700, 'mono');
    body += text(218, y + 1, entry.message, 14, c.text, 600);
    body += text(844, y + 1, entry.detail, 10, c.muted, 650, 'mono');
    body += text(1122, y + 1, entry.when, 9, c.faint, 650, 'mono');
  });
  body += `<line x1="104" y1="245" x2="1206" y2="245" stroke="${c.border}"/>`;
  body += text(104, 264, 'GENERATED ENTRY HASHES  /  A SHORT LOG OF WHAT I AM LEARNING, BUILDING AND SHIPPING.', 9, c.muted, 600, 'mono');
  return base(themeName, 1280, 290, '01  /  ABOUT', 'The build log.', body);
}

function makeStack(themeName) {
  const c = themes[themeName];
  const items = config.stack;
  let body = '';
  const startX = 34, y = 94, tileW = 143, tileH = 116, gap = 12;
  items.forEach((item, i) => {
    const x = startX + i * (tileW + gap);
    body += `<rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="13" fill="${c.panel}" stroke="${c.border}"/>`;
    body += `<rect x="${x + 15}" y="${y + 16}" width="40" height="40" rx="9" fill="${c.panel2}" stroke="${c.line}"/>`;
    body += `<rect class="sq" x="${x + 15}" y="${y + 16}" width="40" height="40" rx="9" fill="url(#glow)" style="animation-delay:${i * .16}s"/>`;
    body += `<text x="${x + 35}" y="${y + 42}" text-anchor="middle" font-size="${item.symbol.length > 2 ? 11 : 15}" font-weight="800" fill="${i % 2 ? c.cyan : c.accent}" class="mono">${esc(item.symbol)}</text>`;
    body += text(x + 15, y + 79, item.name, 13, c.text, 700);
    body += text(x + 15, y + 99, item.note, 8, c.muted, 700, 'mono');
  });
  body += text(34, 236, 'TOOLS I USE, BUILD WITH OR AM ACTIVELY EXPLORING.', 9, c.faint, 600, 'mono');
  return base(themeName, 1280, 260, '02  /  TOOLCHAIN', 'A practical stack, not a badge collection.', body);
}

function makeStats(themeName) {
  const c = themes[themeName];
  const stats = github?.stats;
  const entries = [
    ['COMMITS', stats?.commits],
    ['PULL REQUESTS', stats?.pullRequests],
    ['ISSUES', stats?.issues],
    ['STARS', stats?.stars],
    ['PUBLIC REPOS', stats?.publicRepositories]
  ];
  const max = Math.max(1, ...entries.map(([, value]) => Number(value ?? 0)));
  let body = '';
  const startX = 34, chartY = 185, barW = 74, gap = 39;
  entries.forEach(([label, value], i) => {
    const x = startX + i * (barW + gap);
    const height = value == null ? 11 : 20 + Math.log1p(Number(value)) / Math.log1p(max) * 72;
    body += `<line x1="${x}" y1="${chartY}" x2="${x + barW}" y2="${chartY}" stroke="${c.border}"/>`;
    const blocks = Math.max(1, Math.round(height / 11));
    for (let level = 0; level < blocks; level++) {
      const fill = value == null ? c.empty : c.tile[Math.min(c.tile.length - 1, Math.floor((level / Math.max(1, blocks - 1)) * (c.tile.length - 1)))];
      for (let column = 0; column < 5; column++) {
        const bx = x + 6 + column * 12;
        const by = chartY - 12 - level * 12;
        body += `<rect class="sq" x="${bx}" y="${by}" width="10" height="10" rx="2" fill="${fill}" style="animation-delay:${((i * 5 + level * 5 + column) / 55).toFixed(2)}s"/>`;
      }
    }
    body += text(x + barW / 2, 216, value == null ? '—' : num(value), 18, c.text, 750, 'mono').replace('<text ', '<text text-anchor="middle" ');
    body += text(x + barW / 2, 237, label, 8.5, c.muted, 700, 'mono').replace('<text ', '<text text-anchor="middle" ');
  });
  body += `<rect x="34" y="247" width="562" height="27" rx="8" fill="${c.panel2}" stroke="${c.border}"/>`;
  body += text(47, 265, github ? `LAST SYNC  /  ${new Date(github.fetchedAt).toISOString().slice(0,10)}` : 'SYNC PENDING  /  LIVE NUMBERS APPEAR AFTER THE FIRST WORKFLOW RUN', 8, github ? c.cyan : c.muted, 650, 'mono');
  return base(themeName, 630, 285, '03  /  GITHUB SIGNAL', 'Activity, measured.', body);
}

function makeLanguages(themeName) {
  const c = themes[themeName];
  const languages = (github?.languages ?? []).slice(0, 5);
  const total = languages.reduce((sum, item) => sum + Number(item.percent ?? 0), 0);
  const cells = [];
  const counts = languages.map((language) => Math.max(0, Math.round(Number(language.percent ?? 0))));
  let filled = counts.reduce((sum, v) => sum + v, 0);
  if (filled > 100) {
    let over = filled - 100;
    for (let i = counts.length - 1; i >= 0 && over > 0; i--) {
      const reduction = Math.min(counts[i], over);
      counts[i] -= reduction; over -= reduction;
    }
  }
  let colorRanges = [];
  let start = 0;
  languages.forEach((language, i) => { colorRanges.push({ start, end: start + (counts[i] ?? 0), color: c.tile[Math.max(2, c.tile.length - 1 - i)] }); start += counts[i] ?? 0; });
  for (let i = 0; i < 100; i++) {
    const range = colorRanges.find((r) => i >= r.start && i < r.end);
    const x = 34 + (i % 10) * 22, y = 110 + Math.floor(i / 10) * 16;
    cells.push(square(x, y, 14, range?.color ?? c.empty, i * .012, 2, range ? 1 : .68));
  }
  let body = cells.join('');
  if (!github) {
    body += text(285, 139, 'WAITING FOR THE FIRST', 11, c.muted, 650, 'mono');
    body += text(285, 161, 'LANGUAGE DATA SYNC', 11, c.muted, 650, 'mono');
  } else {
    languages.slice(0, 5).forEach((language, i) => {
      const y = 123 + i * 29;
      body += `<rect x="286" y="${y - 9}" width="9" height="9" rx="2" fill="${c.tile[Math.max(2, c.tile.length - 1 - i)]}"/>`;
      body += text(305, y, language.name, 11, c.text, 650);
      body += text(561, y, pct(language.percent), 10, c.muted, 650, 'mono').replace('<text ', '<text text-anchor="end" ');
    });
    body += text(286, 275, `${languages.length} TOP LANGUAGES  /  ${pct(total)} DISPLAYED`, 8, c.faint, 650, 'mono');
  }
  return base(themeName, 630, 285, '04  /  LANGUAGE MIX', 'What the code is made of.', body);
}

function makeStreak(themeName) {
  const c = themes[themeName];
  const days = github?.calendar ?? [];
  const recent = days.slice(-364);
  const counts = recent.map((day) => Number(day.contributionCount ?? 0));
  let longest = 0, run = 0, runStart = -1, longestStart = -1, longestEnd = -1;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > 0) {
      if (run === 0) runStart = i;
      run++;
      if (run > longest) { longest = run; longestStart = runStart; longestEnd = i; }
    } else { run = 0; runStart = -1; }
  }
  let current = 0, currentStart = -1, currentEnd = -1;
  let currentIndex = counts.length - 1;
  if (currentIndex >= 0 && counts[currentIndex] === 0 && currentIndex > 0 && counts[currentIndex - 1] > 0) currentIndex--;
  for (let i = currentIndex; i >= 0 && counts[i] > 0; i--) { current++; currentStart = i; if (currentEnd < 0) currentEnd = i; }
  const dateRange = (start, end) => start < 0 || end < 0 ? '—' : `${recent[start]?.date ?? ''} → ${recent[end]?.date ?? ''}`;
  const maxCount = Math.max(1, ...counts);
  let body = '';
  const gridX = 34, gridY = 112, cell = 11, gap = 4;
  if (recent.length) {
    recent.forEach((day, i) => {
      const row = i % 7, col = Math.floor(i / 7);
      const level = Number(day.contributionCount) === 0 ? 0 : clamp(Math.ceil(Number(day.contributionCount) / maxCount * 5), 1, 5);
      const color = level === 0 ? c.empty : c.tile[Math.min(c.tile.length - 1, level + 1)];
      body += square(gridX + col * (cell + gap), gridY + row * (cell + gap), cell, color, (col * 7 + row) * .001, 2, level === 0 ? .8 : 1);
    });
  } else {
    for (let col = 0; col < 52; col++) for (let row = 0; row < 7; row++) {
      body += square(gridX + col * (cell + gap), gridY + row * (cell + gap), cell, c.empty, (col * 7 + row) * .001, 2, .8);
    }
  }
  body += text(34, 255, 'LESS', 8, c.faint, 700, 'mono');
  c.tile.slice(0,5).forEach((color, i) => { body += `<rect x="${75 + i * 20}" y="245" width="12" height="12" rx="2" fill="${color}"/>`; });
  body += text(190, 255, 'MORE', 8, c.faint, 700, 'mono');
  const rightX = 930;
  const metrics = [
    { label: 'TOTAL CONTRIBUTIONS', value: github?.stats?.contributions, y: 137 },
    { label: 'CURRENT STREAK', value: github ? current : null, range: github ? dateRange(currentStart, currentEnd) : null, y: 193 },
    { label: 'LONGEST STREAK', value: github ? longest : null, range: github ? dateRange(longestStart, longestEnd) : null, y: 249 }
  ];
  metrics.forEach((metric) => {
    body += text(rightX, metric.y, metric.label, 9, c.muted, 700, 'mono');
    body += text(rightX, metric.y + 25, metric.value == null ? '—' : num(metric.value), 21, c.text, 750, 'mono');
    if (metric.range) body += text(rightX + 100, metric.y + 24, metric.range, 8, c.faint, 600, 'mono');
  });
  if (!github) body += text(rightX, 284, 'AWAITING PUBLIC CONTRIBUTION DATA', 8, c.faint, 650, 'mono');
  return base(themeName, 1280, 310, '05  /  CONSISTENCY', 'The long game.', body);
}

function makeProjects(themeName) {
  const c = themes[themeName];
  const project = config.projects[0];
  const body = `
    <rect x="34" y="94" width="1212" height="116" rx="15" fill="${c.panel}" stroke="${c.border}"/>
    <rect x="56" y="116" width="62" height="62" rx="12" fill="${c.panel2}" stroke="${c.line}"/>
    <text x="87" y="153" text-anchor="middle" font-size="20" font-weight="800" fill="${c.cyan}" class="mono">${esc(project.symbol)}</text>
    ${text(144, 126, project.status, 9, c.cyan, 750, 'mono')}
    ${text(144, 157, project.name, 24, c.text, 750)}
    ${text(144, 184, 'Location-based business discovery · n8n + Google Places API', 12, c.muted, 500)}
    <g transform="translate(825,125)">
      ${project.tags.map((t, i) => tag(i * 108, 0, t, c, i === 0)).join('')}
    </g>
    <path d="M1170 154 h36 m-12 -12 12 12 -12 12" stroke="${c.accent}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${text(56, 240, 'ONE REAL PUBLIC PROJECT IS BETTER THAN FOUR INFLATED PORTFOLIO CARDS.', 9, c.faint, 650, 'mono')}
  `;
  return base(themeName, 1280, 270, '06  /  SELECTED WORK', 'Built, documented, and open to inspect.', body);
}

function makeFocus(themeName) {
  const c = themes[themeName];
  let body = '';
  const items = config.focus;
  items.forEach((item, i) => {
    const x = 34 + i * 610;
    body += `<rect x="${x}" y="96" width="592" height="146" rx="15" fill="${c.panel}" stroke="${c.border}"/>`;
    body += `<rect x="${x + 20}" y="117" width="54" height="54" rx="10" fill="${c.panel2}" stroke="${c.line}"/>`;
    body += `<text x="${x + 47}" y="150" text-anchor="middle" font-size="${item.symbol.length > 2 ? 10 : 15}" font-weight="800" fill="${i === 0 ? c.accent : c.cyan}" class="mono">${esc(item.symbol)}</text>`;
    body += text(x + 94, 126, item.status, 9, c.cyan, 700, 'mono');
    body += text(x + 94, 154, item.name, 17, c.text, 750);
    body += text(x + 94, 181, item.description, 10.5, c.muted, 500);
    let offset = x + 94;
    item.tags.forEach((label, j) => { body += tag(offset, 198, label, c, j === 0); offset += Math.max(62, label.length * 7.2 + 22) + 7; });
  });
  body += text(34, 272, 'WORK IN PROGRESS  /  NOT PRESENTED AS FINISHED OR PUBLIC RELEASES.', 9, c.faint, 650, 'mono');
  return base(themeName, 1280, 300, '07  /  THE WORKBENCH', 'Current experiments.', body);
}

function makeLink(themeName, link, index) {
  const c = themes[themeName];
  const symbol = link.symbol;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="106" viewBox="0 0 260 106" role="img" aria-label="${esc(link.label)} link">
    <title>${esc(link.label)}: ${esc(link.value)}</title>
    <style>text{font-family:Inter,ui-sans-serif,system-ui,sans-serif}.mono{font-family:"JetBrains Mono",Consolas,monospace}</style>
    <rect x="1" y="1" width="258" height="104" rx="17" fill="${c.bg}" stroke="${c.border}" stroke-width="2"/>
    <rect x="14" y="14" width="232" height="78" rx="13" fill="${c.panel}" stroke="${c.border}"/>
    <rect x="28" y="29" width="46" height="46" rx="9" fill="${c.panel2}" stroke="${c.line}"/>
    <text x="51" y="57" text-anchor="middle" font-size="${symbol.length > 2 ? 10 : 15}" font-weight="800" fill="${index === 1 ? c.cyan : c.accent}" class="mono">${esc(symbol)}</text>
    <text x="88" y="45" font-size="9" font-weight="750" letter-spacing="1" fill="${c.muted}" class="mono">${esc(link.label)}</text>
    <text x="88" y="65" font-size="11" font-weight="650" fill="${c.text}">${esc(link.value)}</text>
    <path d="M222 35 l8 0 0 8 m-8 0 8 -8" stroke="${c.muted}" fill="none" stroke-width="1.4"/>
  </svg>`;
}

function makeFooter(themeName) {
  const c = themes[themeName];
  let body = '';
  const x0 = 34;
  for (let i = 0; i < 42; i++) {
    body += square(x0 + i * 23, 88, 12, c.tile[Math.min(c.tile.length - 1, Math.floor(i / 6))], i * .035, 2, 1);
  }
  body += text(34, 132, 'Everything up-to-date', 11, c.text, 650, 'mono');
  body += `<circle cx="1242" cy="121" r="4" fill="${c.mint}" class="blink"/>`;
  body += text(1168, 126, 'READY', 8, c.muted, 700, 'mono');
  return base(themeName, 1280, 150, '08  /  DEPLOYMENT', '$ git push origin main', body);
}

const builders = {
  header: makeHeader,
  about: makeAbout,
  stack: makeStack,
  stats: makeStats,
  languages: makeLanguages,
  streak: makeStreak,
  projects: makeProjects,
  focus: makeFocus,
  footer: makeFooter
};

for (const themeName of ['dark', 'light']) {
  for (const [name, builder] of Object.entries(builders)) {
    await writeFile(path.join(CARD_DIR, `${name}-${themeName}.svg`), builder(themeName), 'utf8');
  }
  await Promise.all(config.links.map((link, index) => writeFile(path.join(CARD_DIR, `link-${index + 1}-${themeName}.svg`), makeLink(themeName, link, index), 'utf8')));
}

function picture(name, alt, width = '100%') {
  return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">\n  <img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}">\n</picture>`;
}
function linkedPicture(name, alt, url, width = '100%') {
  return `<a href="${esc(url)}">\n${picture(name, alt, width)}\n</a>`;
}
const linkCells = config.links.map((link, i) => `<td align="center">\n<a href="${esc(link.url)}">\n<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/link-${i + 1}-dark.svg"><img src="profile/cards/link-${i + 1}-light.svg" width="250" alt="${esc(link.label)}: ${esc(link.value)}"></picture>\n</a>\n</td>`).join('\n');
const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->
<p align="center">${picture('header', 'Haroon — Information Systems student and AI/software builder')}</p>

${picture('about', 'A short engineering build log')}

${picture('stack', 'Technologies used and explored by Haroon')}

<table>
<tr>
<td width="50%">${picture('stats', 'GitHub activity statistics')}</td>
<td width="50%">${picture('languages', 'Programming language distribution')}</td>
</tr>
</table>

${picture('streak', 'GitHub contribution calendar and streak')}

${linkedPicture('projects', 'Featured public project: Lead Machine', config.projects[0].url)}

${picture('focus', 'Current work in progress: THA Campus Simulator and PITWALL')}

<p align="center"><strong>FIND ME ELSEWHERE</strong></p>
<table>
<tr>
${linkCells}
</tr>
</table>

${picture('footer', 'Animated deployment footer')}
`;
await writeFile(path.join(ROOT, 'README.md'), readme, 'utf8');
console.log(`Rendered ${Object.keys(builders).length * 2 + config.links.length * 2} SVG cards and README.md.`);
