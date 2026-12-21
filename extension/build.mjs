// Builds the extension for Chrome (and every Chromium browser) and Firefox from one source tree.
//   node extension/build.mjs            → extension/dist/chrome, extension/dist/firefox
//   node extension/build.mjs --watch    → rebuild on change
//   node extension/build.mjs --pack     → build, then extension/dist/jobhackers-{chrome,firefox}-<version>.zip for the stores
// The app origin and the Firebase web config are baked in at build time: EXT_APP_ORIGIN (default the production
// app) and the NEXT_PUBLIC_FIREBASE_* variables, read from the environment or .env.local. Nothing secret goes in —
// the Firebase web config is public by design; the member's session is what the extension guards, and it never
// leaves the browser's extension storage.

import { build, context } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const watch = process.argv.includes("--watch");
const pack = process.argv.includes("--pack");

const env = { ...readDotEnv(path.join(root, ".env.local")), ...process.env };
const appOrigin = (env.EXT_APP_ORIGIN ?? "https://app.jobhackers.global").replace(/\/+$/, "");
const firebase = {
  apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
for (const [k, v] of Object.entries(firebase)) if (!v) { console.error(`Missing Firebase config: ${k}. Set NEXT_PUBLIC_FIREBASE_* in the environment or .env.local.`); process.exit(1); }

const base = JSON.parse(await readFile(path.join(here, "manifest.base.json"), "utf8"));
const version = base.version;
const manifests = {
  chrome: { ...base, background: { service_worker: "background.js", type: "module" } },
  // Firefox runs MV3 backgrounds as event pages, not service workers, and wants an id to sign the build.
  firefox: (() => { const { optional_host_permissions, ...rest } = base; return { ...rest, optional_permissions: optional_host_permissions, background: { scripts: ["background.js"], type: "module" }, browser_specific_settings: { gecko: { id: "extension@jobhackers.global", strict_min_version: "121.0" } } }; })(),
};

const define = {
  __APP_ORIGIN__: JSON.stringify(appOrigin),
  __EXT_VERSION__: JSON.stringify(version),
  __FIREBASE_CONFIG__: JSON.stringify(firebase),
};
const common = { bundle: true, sourcemap: watch ? "inline" : false, minify: !watch, target: ["chrome120", "firefox121"], define, logLevel: "info" };
const entries = (outdir) => [
  { ...common, entryPoints: [path.join(here, "src/background/index.ts")], outfile: path.join(outdir, "background.js"), format: "esm" },
  { ...common, entryPoints: [path.join(here, "src/content/app.ts")], outfile: path.join(outdir, "app.js"), format: "iife" },
  { ...common, entryPoints: [path.join(here, "src/popup/popup.ts")], outfile: path.join(outdir, "popup.js"), format: "iife" },
  // Injected into an application form's page on the member's click (src/background/apply.ts) — never a declared content script.
  { ...common, entryPoints: [path.join(here, "src/content/applyPage.ts")], outfile: path.join(outdir, "applyPage.js"), format: "iife" },
];

async function statics(target, outdir) {
  await mkdir(outdir, { recursive: true });
  const text = JSON.stringify(manifests[target], null, 2).replaceAll("__APP_ORIGIN__", appOrigin);
  await writeFile(path.join(outdir, "manifest.json"), text);
  await cp(path.join(here, "icons"), path.join(outdir, "icons"), { recursive: true });
  for (const f of ["popup.html", "popup.css"]) await cp(path.join(here, "src/popup", f), path.join(outdir, f));
}

const dist = path.join(here, "dist");
await rm(dist, { recursive: true, force: true });
for (const target of Object.keys(manifests)) {
  const outdir = path.join(dist, target);
  await statics(target, outdir);
  if (watch) { for (const e of entries(outdir)) (await context(e)).watch(); }
  else for (const e of entries(outdir)) await build(e);
}
console.log(`${watch ? "watching" : "built"} v${version} for ${appOrigin} → ${path.relative(root, dist)}/{chrome,firefox}`);
if (pack && !watch) {
  if (appOrigin !== "https://app.jobhackers.global") console.warn(`Packing a build that points at ${appOrigin} — not the production app.`);
  for (const target of Object.keys(manifests)) {
    const zip = path.join(dist, `jobhackers-${target}-${version}.zip`);
    execFileSync("zip", ["-qr", "-X", zip, "."], { cwd: path.join(dist, target) });
    console.log(`packed ${path.relative(root, zip)}`);
  }
}

function readDotEnv(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}
