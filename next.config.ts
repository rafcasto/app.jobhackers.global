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
  // @sparticuz/chromium reads its brotli archives (bin/*.br) by path at runtime, so the file tracer never sees them and
  // Vercel ships the function without them ("input directory .../@sparticuz/chromium/bin does not exist"). Ship them.
  outputFileTracingIncludes: { "/api/pdf": ["./node_modules/@sparticuz/chromium/bin/**/*"] },
  // Pages renamed to career-ops' words (docs/TERMINOLOGY_REALIGNMENT.md). Old links — the extension, emails, bookmarks — keep working.
  redirects() {
    return [
      { source: "/pipeline/discover", destination: "/explore", permanent: true },
      { source: "/pipeline/messaging", destination: "/followups", permanent: true },
      { source: "/pipeline/dashboard", destination: "/analytics", permanent: true },
      { source: "/pipeline/tracker", destination: "/pipeline", permanent: true },
      { source: "/pipeline/tracker/:path*", destination: "/pipeline/:path*", permanent: true },
      { source: "/compass/narrative", destination: "/profile/narrative", permanent: true },
      { source: "/compass/true-north", destination: "/profile/targets", permanent: true },
      { source: "/compass/companies", destination: "/portals", permanent: true },
      { source: "/artefacts/master-cv", destination: "/cv", permanent: true },
      { source: "/artefacts/story-bank", destination: "/story-bank", permanent: true },
      { source: "/artefacts/linkedin", destination: "/linkedin", permanent: true },
    ];
  },
};

export default nextConfig;
