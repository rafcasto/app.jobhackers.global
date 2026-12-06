import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // A lockfile in the home folder confused Turbopack's root detection — pin it here.
  // undici: career-ops' vendored HTTP transport (lib/discover/careerops) imports it on demand and falls back to Node's
  // built-in fetch when the import fails. The package isn't a dependency, so the import resolves to a module that throws.
  turbopack: { root: path.resolve("."), resolveAlias: { undici: "./lib/discover/undici-absent.mjs" } },
  // firebase-admin and the Anthropic SDK are server-only Node packages.
  serverExternalPackages: ["firebase-admin", "@anthropic-ai/sdk", "unpdf", "mammoth", "puppeteer-core", "@sparticuz/chromium"],
};

export default nextConfig;
