import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildSampleData,
  configPath,
  dataPath,
  defaultCardsRoot,
  renderProfile,
  VALID_THEMES
} from "./render.mjs";
import { validateCards } from "./core/validate.mjs";

const config = JSON.parse(await readFile(configPath, "utf8"));
const data = existsSync(dataPath)
  ? JSON.parse(await readFile(dataPath, "utf8"))
  : buildSampleData(config);

const tempRoot = await mkdtemp(join(tmpdir(), "gps-verify-"));
let allPassed = true;

console.log("[verify:themes] Rendering & validating all 5 themes in isolated temp directories...\n");
console.log(
  "THEME".padEnd(12) +
    "SHADER".padEnd(14) +
    "SVGS".padEnd(7) +
    "HEADER(L/D)".padEnd(17) +
    "MAX KB".padEnd(10) +
    "TOTAL KB".padEnd(11) +
    "STATUS"
);
console.log("-".repeat(82));

try {
  for (const style of VALID_THEMES) {
    const outDir = join(tempRoot, style);
    const cfgForTheme = {
      ...config,
      theme: {
        ...(config.theme || {}),
        style,
        portraitEffect: "auto"
      }
    };
    const res = await renderProfile({
      config: cfgForTheme,
      data,
      styleOverride: style,
      outCardsRoot: outDir,
      writeReadme: false
    });
    const report = await validateCards(outDir);
    const headerL = report.files.find((f) => f.file === "light/header.svg")?.sizeKb ?? 0;
    const headerD = report.files.find((f) => f.file === "dark/header.svg")?.sizeKb ?? 0;
    const maxKb = Math.max(0, ...report.files.map((f) => f.sizeKb));
    const totalKb = report.files.reduce((s, f) => s + f.sizeKb, 0);
    const status = report.ok
      ? report.warnings.length
        ? `PASS (${report.warnings.length} warn)`
        : "PASS"
      : `FAIL (${report.errors.length} err)`;

    if (!report.ok) allPassed = false;

    console.log(
      style.padEnd(12) +
        res.resolvedEffect.padEnd(14) +
        String(report.files.length).padEnd(7) +
        `${headerL.toFixed(1)}/${headerD.toFixed(1)} KB`.padEnd(17) +
        `${maxKb.toFixed(1)} KB`.padEnd(10) +
        `${totalKb.toFixed(1)} KB`.padEnd(11) +
        status
    );

    if (report.errors.length) {
      for (const err of report.errors) console.error(`  [ERR] ${err}`);
    }
    if (report.warnings.length) {
      for (const warn of report.warnings) console.warn(`  [WARN] ${warn}`);
    }
  }
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}

// Restore default config render (matrix) cleanly into profile/cards/ & README.md
const restored = await renderProfile({
  config,
  data,
  outCardsRoot: defaultCardsRoot,
  writeReadme: true
});
const finalCheck = await validateCards(defaultCardsRoot);
console.log(
  `\n[verify:themes] Restored default '${restored.style}' (${finalCheck.files.length} SVGs, ${finalCheck.warnings.length} warnings, ${finalCheck.errors.length} errors).`
);

if (!allPassed || !finalCheck.ok) {
  process.exit(1);
}
