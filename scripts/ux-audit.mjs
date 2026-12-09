#!/usr/bin/env node
// Refactoring-UI static audit. Counts token-system drift in className strings across app/ + components/.
// Usage: node scripts/ux-audit.mjs [--json] [--label before]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];
const files = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") && files.push(p); } };
ROOTS.forEach(walk);

const SPACE = "(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-y|space-x)";
const checks = [
  // [id, principle, weight, regex, description]
  ["arbitrary-text", "Typography", 1, /\btext-\[\d+(?:\.\d+)?px\]/g, "Off-scale font size (text-[Npx])"],
  ["arbitrary-space", "Spacing", 1, new RegExp(`\\b-?${SPACE}-\\[[^\\]]+\\]`, "g"), "Off-scale spacing (p-[..], gap-[..])"],
  ["odd-space", "Spacing", 0.25, new RegExp(`\\b-?${SPACE}-(?:0\\.5|2\\.5|3\\.5|5|7|9|11|14)\\b`, "g"), "Spacing outside 4/8/16/24/32/48/64 rhythm (½-steps, 5, 7…)"],
  ["arbitrary-leading", "Typography", 0.5, /\bleading-\[[^\]]+\]/g, "Arbitrary line-height"],
  ["arbitrary-tracking", "Typography", 0.25, /\btracking-\[[^\]]+\]/g, "Arbitrary letter-spacing"],
  ["hex-color", "Color", 2, /\b(?:bg|text|border|ring|fill|stroke)-\[#[0-9a-fA-F]{3,8}\]/g, "Hard-coded hex colour outside palette"],
  ["off-palette", "Color", 1, /\b(?:text|bg|border|ring)-(?:gray|slate|zinc|neutral|stone|red|green|blue|amber|yellow|emerald|orange|sky|indigo|black)(?:-\d{2,3})?\b/g, "Tailwind default colour, not brand token"],
  ["tiny-text", "Typography", 1, /\btext-\[(?:9|10|11)px\]/g, "Text below 12px"],
  ["opacity-text", "Color", 0.5, /\btext-jh-(?:ink|body|mute)\/\d+\b/g, "Text colour via opacity (unpredictable contrast)"],
  ["arbitrary-radius", "Depth", 0.5, /\brounded-\[[^\]]+\]/g, "Off-scale border radius"],
  ["arbitrary-shadow", "Depth", 1, /\bshadow-(?:\[[^\]]+\]|sm|md|lg|xl|2xl)\b/g, "Shadow outside jh-1/2/3 elevation scale"],
  ["no-focus-outline", "Accessibility", 2, /\b(?:outline-none|focus:outline-none)\b(?![^"]*focus(?:-visible)?:ring)/g, "Focus outline removed without ring"],
];

const per = Object.fromEntries(checks.map(([id]) => [id, 0]));
const perFile = {};
let iconBtnNoLabel = 0, clickableDiv = 0, lowContrast = 0;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  let fileHits = 0;
  for (const [id, , , re] of checks) { const n = (src.match(re) || []).length; per[id] += n; fileHits += n; }
  // <button className="icon-btn..."> without aria-label in the same tag
  for (const m of src.matchAll(/<button\b[^>]*className=["{`][^>]*icon-btn[^>]*>/g)) if (!/aria-label/.test(m[0])) iconBtnNoLabel++;
  for (const m of src.matchAll(/<(?:div|span)\b[^>]*onClick=/g)) if (!/role=/.test(m[0])) clickableDiv++;
  // Text set in mute-2 (#9aa0ad ≈ 2.6:1 on white). Decorative icons (<Capitalised …/>) and "·" separators are exempt.
  for (const m of src.matchAll(/<([A-Za-z]\w*)\b[^>]*text-jh-mute-2[^>]*>(·?)/g)) if (/^[a-z]/.test(m[1]) && m[2] !== "·") { lowContrast++; fileHits++; }
  for (const m of src.matchAll(/["'`:]\s*["'`]?text-jh-mute-2["'`]/g)) { lowContrast++; fileHits++; }
  perFile[f] = fileHits;
}
const extra = [
  ["low-contrast-text", "Color", 2, lowContrast, "Text in mute-2 (#9aa0ad ≈ 2.6:1 on white — fails WCAG AA)"],
  ["icon-btn-no-label", "Accessibility", 3, iconBtnNoLabel, "Icon button without aria-label"],
  ["clickable-div", "Accessibility", 2, clickableDiv, "onClick on div/span without role"],
];
const rows = [...checks.map(([id, p, w, , d]) => [id, p, w, per[id], d]), ...extra];

// Score: 10 − weighted violations per 1,000 lines (capped). Per principle too.
const loc = files.reduce((a, f) => a + readFileSync(f, "utf8").split("\n").length, 0);
const kchars = files.reduce((a, f) => a + readFileSync(f, "utf8").length, 0) / 1000;
const byP = {};
for (const [, p, w, n] of rows) byP[p] = (byP[p] || 0) + w * n;
// 20 weighted points of drift costs one point of score; per principle, and overall as the mean of principles.
const score = (pts) => Math.max(0, +(10 - pts / 20).toFixed(1));
const principles = Object.fromEntries(Object.entries(byP).map(([p, pts]) => [p, { points: +pts.toFixed(1), score: score(pts) }]));
const total = rows.reduce((a, [, , w, n]) => a + w * n, 0);
const result = { label: process.argv.includes("--label") ? process.argv[process.argv.indexOf("--label") + 1] : "", files: files.length, loc, kchars: Math.round(kchars), weightedPoints: +total.toFixed(1), overall: +(Object.values(byP).reduce((a, p) => a + score(p), 0) / Object.keys(byP).length).toFixed(1), principles, checks: rows.map(([id, p, w, n, d]) => ({ id, principle: p, weight: w, count: n, description: d })), worstFiles: Object.entries(perFile).sort((a, b) => b[1] - a[1]).slice(0, 10) };

if (process.argv.includes("--json")) { console.log(JSON.stringify(result, null, 2)); process.exit(0); }
console.log(`Refactoring-UI audit ${result.label}  — ${files.length} files, ${loc} lines`);
console.log(`Overall: ${result.overall}/10  (weighted points ${result.weightedPoints})\n`);
for (const [p, v] of Object.entries(principles)) console.log(`  ${p.padEnd(14)} ${String(v.score).padStart(4)}/10  (${v.points} pts)`);
console.log("\nChecks:");
for (const c of result.checks) console.log(`  ${String(c.count).padStart(4)}  ×${c.weight}  ${c.id.padEnd(20)} ${c.description}`);
console.log("\nWorst files:"); for (const [f, n] of result.worstFiles) console.log(`  ${String(n).padStart(4)}  ${f}`);
