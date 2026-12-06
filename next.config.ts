import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // A lockfile in the home folder confused Turbopack's root detection — pin it here.
  turbopack: { root: path.resolve(".") },
  // firebase-admin and the Anthropic SDK are server-only Node packages.
  serverExternalPackages: ["firebase-admin", "@anthropic-ai/sdk", "unpdf", "mammoth", "puppeteer-core", "@sparticuz/chromium"],
};

export default nextConfig;
