// SEEK's addresses, with no other import — the extension bundles this (read-postings), and lib/discover/seekSearches.ts
// re-exports it beside the vendored scanner.

export const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };

/** A SEEK search results page — the SEO path upstream builds: {nz|au}.seek.com/<keyword>-jobs[/in-<Location>]. */
export function isSeekSearchUrl(url: string): boolean {
  if (!/^(nz|au)\.seek\.com$/.test(hostOf(url))) return false;
  try { return /^\/[a-z0-9-]+-jobs(\/in-[A-Za-z0-9-]+)?\/?$/.test(new URL(url).pathname); } catch { return false; }
}

/** One SEEK ad: /job/<id> on either site's host, or www.seek.com.au where upstream records AU ads. */
export function isSeekPostingUrl(url: string): boolean {
  if (!/^((nz|au)\.seek\.com|(www\.)?seek\.com\.au)$/.test(hostOf(url))) return false;
  try { return /^\/job\/\d+\/?$/.test(new URL(url).pathname); } catch { return false; }
}

/**
 * The URL to read a SEEK AU ad from. scan-seek.mjs records AU ads under www.seek.com.au (so they dedup with jobstreet's),
 * which refuses a plain fetch; au.seek.com serves the same ad, on the origin the search pages already had permission
 * for. The row keeps the recorded URL.
 */
export function seekFetchUrl(url: string): string {
  const m = /^https?:\/\/(?:www\.)?seek\.com\.au(\/job\/\d+)(?:[/?#].*)?$/i.exec(url.trim());
  return m ? `https://au.seek.com${m[1]}` : url;
}
