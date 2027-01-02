import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";

import {
  buildSampleData,
  configPath,
  dataPath,
  defaultCardsRoot,
  readmePath,
  renderProfile,
  VALID_THEMES
} from "./render.mjs";

const port = Number(process.env.PORT || 4173);

const MIME = {
  ".svg": "image/svg+xml; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg"
};

// In-memory theme render cache for ?theme=<style> live switching without touching disk
const themeCache = new Map();

async function getLiveThemeBundle(style) {
  const configRaw = await readFile(configPath, "utf8");
  const dataRaw = existsSync(dataPath) ? await readFile(dataPath, "utf8") : "";
  const cacheKey = `${style}|${configRaw.length}|${dataRaw.length}|${configRaw}`;
  const cached = themeCache.get(style);
  if (cached && cached.key === cacheKey) return cached;

  const config = JSON.parse(configRaw);
  const data = dataRaw ? JSON.parse(dataRaw) : buildSampleData(config);
  const rendered = await renderProfile({
    config: {
      ...config,
      theme: {
        ...(config.theme || {}),
        style,
        portraitEffect: style === (config.theme?.style || "matrix") ? config.theme?.portraitEffect || "auto" : "auto"
      }
    },
    data,
    styleOverride: style,
    outCardsRoot: null,
    writeReadme: false
  });
  const entry = { key: cacheKey, config, rendered };
  themeCache.set(style, entry);
  return entry;
}

/**
 * Converts README.md <picture> markup into a single forced light or dark HTML column.
 */
function renderReadmeForTheme(readmeMd, mode, imgPrefix = "/profile/cards/") {
  const withoutComments = readmeMd.replace(/<!--[\s\S]*?-->/g, "").trim();
  const forced = withoutComments.replace(/<picture>[\s\S]*?<\/picture>/g, (block) => {
    const srcMatch =
      block.match(new RegExp(`prefers-color-scheme:\\s*${mode}\\)["'][^>]*srcset=["']([^"']+)["']`)) ||
      block.match(/src=["']([^"']+)["']/);
    const altMatch = block.match(/alt=["']([^"']*)["']/);
    const widthMatch = block.match(/width=["']([^"']+)["']/);
    const rawSrc = (srcMatch ? srcMatch[1] : "").replace(/^\.\/profile\/cards\//, imgPrefix);
    const alt = altMatch ? altMatch[1] : "";
    const width = widthMatch ? widthMatch[1] : "100%";
    return `<img src="${rawSrc}" alt="${alt}" style="width:${width};vertical-align:top;" />`;
  });

  return forced
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => (chunk.startsWith("<p") ? chunk : `<p>${chunk}</p>`))
    .join("\n");
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url || "/", `http://127.0.0.1:${port}`);
    const urlPath = parsed.pathname;

    // 1. Static disk SVGs (default mode)
    if (urlPath.startsWith("/profile/cards/")) {
      const rel = urlPath.replace("/profile/cards/", "").replace(/\.\./g, "");
      const target = resolve(defaultCardsRoot, rel);
      if (target.startsWith(defaultCardsRoot) && existsSync(target)) {
        const buf = await readFile(target);
        res.writeHead(200, {
          "Content-Type": MIME[extname(target)] || "application/octet-stream",
          "Cache-Control": "no-store"
        });
        res.end(buf);
        return;
      }
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    // 2. On-demand in-memory theme SVGs (/preview-cards/<style>/<mode>/<file>)
    const liveMatch = urlPath.match(/^\/preview-cards\/([a-z-]+)\/(light|dark)\/([a-z0-9-]+\.svg)$/);
    if (liveMatch) {
      const [, style, mode, file] = liveMatch;
      if (VALID_THEMES.includes(style)) {
        const { rendered } = await getLiveThemeBundle(style);
        const svg = rendered.buffers[mode]?.get(file);
        if (svg) {
          res.writeHead(200, { "Content-Type": MIME[".svg"], "Cache-Control": "no-store" });
          res.end(svg);
          return;
        }
      }
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    // 3. Main preview page (supports ?theme=<style> live switcher)
    const configRaw = await readFile(configPath, "utf8");
    const config = JSON.parse(configRaw);
    const defaultStyle = config.theme?.style || "matrix";
    const requestedTheme = parsed.searchParams.get("theme");
    const activeTheme = requestedTheme && VALID_THEMES.includes(requestedTheme) ? requestedTheme : null;

    let readmeRaw;
    let imgPrefix;
    let displayStyle;
    let displayShader;

    if (activeTheme) {
      const { rendered } = await getLiveThemeBundle(activeTheme);
      readmeRaw = rendered.readme;
      imgPrefix = `/preview-cards/${activeTheme}/`;
      displayStyle = rendered.style;
      displayShader = rendered.resolvedEffect;
    } else {
      readmeRaw = await readFile(readmePath, "utf8");
      imgPrefix = "/profile/cards/";
      displayStyle = defaultStyle;
      displayShader = config.theme?.portraitEffect || "auto";
    }

    const lightHtml = renderReadmeForTheme(readmeRaw, "light", imgPrefix);
    const darkHtml = renderReadmeForTheme(readmeRaw, "dark", imgPrefix);

    const themeLinks = VALID_THEMES.map((t) => {
      const isActive = t === displayStyle;
      const href = t === defaultStyle && !activeTheme ? "/" : `/?theme=${t}`;
      return `<a class="btn${isActive ? " active" : ""}" href="${href}">${t}</a>`;
    }).join("");

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>github-profile-studio · ${displayStyle} preview</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;padding:20px 24px 48px;background:#0d1117;color:#e6edf3;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}
    header{max-width:1840px;margin:0 auto 20px;display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}
    h1{margin:0;font-size:17px;font-weight:700}
    .meta{font-size:13px;color:#8b949e;margin-top:2px}
    .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
    .controls{display:flex;gap:6px;align-items:center}
    .lbl{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#8b949e;margin-right:4px}
    .btn{background:#161b22;color:#c9d1d9;border:1px solid #30363d;border-radius:7px;padding:6px 11px;font-size:12.5px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-block}
    .btn:hover{border-color:#58a6ff}
    .btn.active{background:#238636;border-color:#2ea043;color:#fff}
    .board{max-width:1840px;margin:0 auto;display:flex;gap:24px;justify-content:center;align-items:flex-start;flex-wrap:wrap}
    .pane{width:896px;flex:0 0 896px;border-radius:12px;padding:24px;border:1px solid}
    .pane.light{background:#ffffff;border-color:#d0d7de;color:#1f2328}
    .pane.dark{background:#0d1117;border-color:#30363d;color:#e6edf3}
    .pane-tag{font-size:11px;font-weight:700;letter-spacing:.08em;opacity:.6;margin:0 0 14px;text-transform:uppercase}
    .readme p{margin:0 0 10px;line-height:0}
    .readme a{text-decoration:none}
    body[data-view="light"] .pane.dark{display:none}
    body[data-view="dark"] .pane.light{display:none}
  </style>
</head>
<body data-view="both">
  <header>
    <div>
      <h1>github-profile-studio · Live README Preview</h1>
      <div class="meta">style: ${displayStyle} · accent: ${config.theme?.accent} · shader: ${displayShader} · animation: ${config.theme?.animation} · exact 896px GitHub width</div>
    </div>
    <div class="bar">
      <div class="controls">
        <span class="lbl">Theme</span>
        ${themeLinks}
      </div>
      <div class="controls">
        <span class="lbl">View</span>
        <button class="btn active" data-set="both">Side-by-Side</button>
        <button class="btn" data-set="light">Light Only</button>
        <button class="btn" data-set="dark">Dark Only</button>
      </div>
    </div>
  </header>
  <main class="board">
    <section class="pane light">
      <div class="pane-tag">Light Mode · 896px GitHub Column</div>
      <div class="readme">${lightHtml}</div>
    </section>
    <section class="pane dark">
      <div class="pane-tag">Dark Mode · 896px GitHub Column</div>
      <div class="readme">${darkHtml}</div>
    </section>
  </main>
  <script>
    document.querySelectorAll('button[data-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.body.dataset.view = btn.dataset.set;
        document.querySelectorAll('button[data-set]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
  </script>
</body>
</html>`;

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Preview error: ${err.message}`);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[preview] Serving Light & Dark README preview at http://localhost:${port}`);
});
