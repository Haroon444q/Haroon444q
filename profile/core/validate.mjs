import { readdir, readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultCardsRoot = resolve(__dirname, "../cards");

function checkXmlWellFormed(svg) {
  const cleaned = svg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "<style></style>")
    .replace(/<\?xml[\s\S]*?\?>/gi, "");

  const tagRe = /<\/?([A-Za-z_][\w:.-]*)(?:\s[^<>]*?)?\/?>/g;
  const stack = [];
  let match;
  while ((match = tagRe.exec(cleaned)) !== null) {
    const token = match[0];
    const tag = match[1];
    if (token.startsWith("</")) {
      const top = stack.pop();
      if (top !== tag) {
        return `Mismatched closing tag </${tag}> (expected </${top || "none"}>)`;
      }
    } else if (!token.endsWith("/>")) {
      stack.push(tag);
    }
  }
  if (stack.length > 0) {
    return `Unclosed XML tag(s): ${stack.join(", ")}`;
  }
  return null;
}

const AMBIENT_KEYFRAMES = new Set([
  "sweep",
  "shimmer",
  "blink",
  "cursor",
  "pulse",
  "bppulse",
  "rblink",
  "softin"
]);

function checkContentAnimations(svg) {
  const issues = [];
  const styleMatches = [...svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
  const css = styleMatches.map((m) => m[1]).join("\n");
  if (!css) return issues;

  // Parse @keyframes blocks (brace-balanced so nested percentage rules work cleanly)
  const keyframeRe = /@keyframes\s+([A-Za-z_][\w-]*)\s*\{/g;
  const keyframes = new Map();
  let match;
  while ((match = keyframeRe.exec(css)) !== null) {
    const name = match[1];
    let depth = 1;
    let i = keyframeRe.lastIndex;
    while (i < css.length && depth > 0) {
      if (css[i] === "{") depth += 1;
      else if (css[i] === "}") depth -= 1;
      i += 1;
    }
    const body = css.slice(keyframeRe.lastIndex, i - 1);
    keyframes.set(name, body);
  }

  for (const [name, body] of keyframes.entries()) {
    if (AMBIENT_KEYFRAMES.has(name.toLowerCase())) continue;

    // 1. Check final keyframe (100% or to) never hides or dims content
    const stopRe = /([^{}]+)\{([^{}]*)\}/g;
    let stopMatch;
    while ((stopMatch = stopRe.exec(body)) !== null) {
      const selector = stopMatch[1].trim().toLowerCase();
      const decls = stopMatch[2];
      const isFinal = /(?:^|,|\s)(?:100%|to)(?:$|\s|,)/i.test(selector);
      if (isFinal) {
        const opMatch = decls.match(/opacity\s*:\s*([0-9]*\.?[0-9]+)/i);
        if (opMatch && Number(opMatch[1]) < 0.9) {
          issues.push(`Content @keyframes '${name}' ends at opacity:${opMatch[1]} (< 0.9)`);
        }
        const scaleZero = /transform\s*:[^;]*scale[XY]?\(\s*0(?:\.0+)?\s*\)/i.test(decls);
        if (scaleZero) {
          issues.push(`Content @keyframes '${name}' ends collapsed (scale 0)`);
        }
        const offsetMatch = decls.match(/stroke-dashoffset\s*:\s*([0-9]*\.?[0-9]+)/i);
        if (offsetMatch && Number(offsetMatch[1]) > 0) {
          issues.push(`Content @keyframes '${name}' ends un-drawn (stroke-dashoffset:${offsetMatch[1]})`);
        }
      }
    }

    // 2. Check no non-ambient keyframe that changes opacity loops infinitely
    const dimsOpacity = /opacity\s*:\s*(?:0(?:\.\d+)?|\.\d+)/i.test(body);
    if (dimsOpacity) {
      const animUseRe = new RegExp(`animation\\s*:[^;}]*\\b${name}\\b[^;}]*\\binfinite\\b`, "i");
      if (animUseRe.test(css)) {
        issues.push(`Content @keyframes '${name}' dims opacity inside an infinite loop`);
      }
    }
  }

  return issues;
}

export async function validateCards(cardsRoot = defaultCardsRoot) {
  const targets = [];
  for (const sub of ["light", "dark"]) {
    const dir = join(cardsRoot, sub);
    if (!existsSync(dir)) continue;
    const files = (await readdir(dir)).filter((f) => f.endsWith(".svg")).sort();
    for (const f of files) targets.push({ rel: `${sub}/${f}`, full: join(dir, f) });
  }

  if (targets.length === 0) {
    return { ok: false, files: [], warnings: [], errors: ["No SVG files found in profile/cards/light/ or profile/cards/dark/"] };
  }

  const results = [];
  const warnings = [];
  const errors = [];

  for (const { rel, full } of targets) {
    const content = await readFile(full, "utf8");
    const info = await stat(full);
    const sizeKb = Number((info.size / 1024).toFixed(1));
    const fileErrors = [];
    const fileWarnings = [];

    const trimmed = content.trim().replace(/^<\?xml[^>]*\?>\s*/i, "");
    if (!trimmed.startsWith("<svg") || !content.includes('xmlns="http://www.w3.org/2000/svg"')) {
      fileErrors.push("Missing <svg> root or xmlns");
    }
    if (!/viewBox="\d+\s+\d+\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?"/.test(content)) {
      fileErrors.push("Missing valid viewBox");
    }
    if (/<script[\s>]/i.test(content) || /\son(?:load|click|mouseover|error)\s*=/i.test(content)) {
      fileErrors.push("Forbidden <script> or inline event handler");
    }
    if (/<foreignObject[\s>]/i.test(content)) {
      fileErrors.push("Forbidden <foreignObject>");
    }
    if (/:hover\b/i.test(content)) {
      fileErrors.push("Forbidden :hover rule");
    }
    // Disallow external http:// or https:// asset links (ignoring xmlns="http://www.w3.org/2000/svg")
    const withoutXmlns = content.replace(/xmlns(?::[a-z]+)?="https?:\/\/[^"]+"/gi, "");
    if (/https?:\/\//i.test(withoutXmlns)) {
      fileErrors.push("External http:// or https:// URL inside SVG");
    }
    if (!/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i.test(content)) {
      fileErrors.push("Missing @media (prefers-reduced-motion: reduce)");
    }

    const xmlErr = checkXmlWellFormed(content);
    if (xmlErr) fileErrors.push(`XML error: ${xmlErr}`);

    const animErrs = checkContentAnimations(content);
    for (const ae of animErrs) fileErrors.push(`Animation bug: ${ae}`);

    if (sizeKb > 120) {
      fileWarnings.push(`Large SVG (${sizeKb} KB > 120 KB target)`);
      warnings.push(`${rel}: ${sizeKb} KB > 120 KB`);
    }

    results.push({ file: rel, sizeKb, errors: fileErrors, warnings: fileWarnings });
    for (const e of fileErrors) errors.push(`${rel}: ${e}`);
  }

  return { ok: errors.length === 0, files: results, warnings, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const verbose = process.argv.includes("--verbose") || process.argv.includes("-v");
  const report = await validateCards(defaultCardsRoot);
  for (const r of report.files) {
    if (verbose || r.errors.length || r.warnings.length) {
      const tag = r.errors.length ? "FAIL" : r.warnings.length ? "WARN" : "PASS";
      const note = [...r.errors, ...r.warnings].join("; ");
      console.log(`[${tag}] ${r.file.padEnd(28)} ${String(r.sizeKb).padStart(6)} KB${note ? `  (${note})` : ""}`);
    }
  }
  const maxFile = report.files.reduce((a, b) => (b.sizeKb > a.sizeKb ? b : a), { file: "-", sizeKb: 0 });
  const totalKb = report.files.reduce((s, r) => s + r.sizeKb, 0).toFixed(1);
  const status = report.ok ? "PASS" : "FAIL";
  console.log(
    `[validate] ${status} · svgs=${report.files.length} · max=${maxFile.sizeKb.toFixed(1)} KB (${maxFile.file}) · total=${totalKb} KB · warnings=${report.warnings.length} · errors=${report.errors.length}`
  );
  if (!report.ok) process.exit(1);
}
