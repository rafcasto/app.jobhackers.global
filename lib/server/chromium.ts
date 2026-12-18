import { existsSync } from "node:fs";
import puppeteer, { type Browser } from "puppeteer-core";

// Headless Chromium for the PDF render — career-ops' generate-pdf.mjs runs Playwright's; a Vercel function has no
// browser, so it brings @sparticuz/chromium (Chromium built for Lambda-class runtimes, extracted to /tmp on first use).
// Locally, a Chrome on the machine is faster and renders with the real system fonts: PDF_CHROME_PATH names it, else the
// usual macOS / Linux locations are tried.

const LOCAL_CHROME = [
  process.env.PDF_CHROME_PATH ?? "",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].filter(Boolean);

export async function launchChromium(): Promise<Browser> {
  const local = process.env.VERCEL ? null : LOCAL_CHROME.find((p) => existsSync(p));
  if (local) return puppeteer.launch({ executablePath: local, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"] });
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, args: chromium.args });
}

/** One document → PDF bytes, the way generate-pdf.mjs prints it: backgrounds on, zero browser margins, the @page rule is the sheet. */
export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready);
    return await page.pdf({ printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" }, preferCSSPageSize: true });
  } finally {
    await browser.close().catch(() => undefined);
  }
}

/** Several documents → PDFs with one browser (the email's CV and cover letter). */
export async function htmlsToPdfs(htmls: string[]): Promise<Uint8Array[]> {
  if (!htmls.length) return [];
  const browser = await launchChromium();
  try {
    const out: Uint8Array[] = [];
    for (const html of htmls) {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate(() => (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready);
      out.push(await page.pdf({ printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" }, preferCSSPageSize: true }));
      await page.close().catch(() => undefined);
    }
    return out;
  } finally {
    await browser.close().catch(() => undefined);
  }
}
