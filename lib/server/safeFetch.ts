import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Fetching a URL a member typed, from our server: the guards career-ops' providers/_ip-guard.mjs and
// _http.mjs apply. Only http(s); the hostname must resolve to a public address (a record pointing at
// 127.0.0.1, 169.254.169.254 or an RFC1918 range is refused); redirects are followed by hand so each hop
// is checked again; the body is capped; everything times out.

const MAX_REDIRECTS = 4;
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_BYTES = 3 * 1024 * 1024;
export const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";

function privateV4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
function privateV6(ip: string): boolean {
  const s = ip.toLowerCase();
  if (s === "::" || s === "::1") return true;
  if (s.startsWith("::ffff:")) { const v4 = s.slice(7); return isIP(v4) === 4 ? privateV4(v4) : true; }
  return s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe8") || s.startsWith("fe9") || s.startsWith("fea") || s.startsWith("feb");
}
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  return v === 4 ? privateV4(ip) : v === 6 ? privateV6(ip) : true;
}

export class FetchRefused extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

async function assertPublicHost(url: URL): Promise<void> {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new FetchRefused("Only http(s) URLs are fetched.");
  if (url.username || url.password) throw new FetchRefused("A URL with credentials isn't fetched.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) throw new FetchRefused("That host isn't reachable from here.");
  if (isIP(host)) { if (isPrivateAddress(host)) throw new FetchRefused("That address isn't reachable from here."); return; }
  let addrs: { address: string }[];
  try { addrs = await lookup(host, { all: true }); } catch { throw new FetchRefused(`${host} doesn't resolve.`, 422); }
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new FetchRefused("That host isn't reachable from here.");
}

export interface SafeResponse { status: number; finalUrl: string; contentType: string; text: string; truncated: boolean }

/** GET with the guards above. Resolves for every HTTP status (the caller reads `status`); throws FetchRefused for a refused URL or a timeout. */
export interface SafeFetchOptions { timeoutMs?: number; maxBytes?: number; accept?: string; method?: "GET" | "POST"; body?: string; headers?: Record<string, string> }

export async function safeFetch(input: string, { timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES, accept = "text/html,application/json;q=0.9,*/*;q=0.8", method = "GET", body, headers = {} }: SafeFetchOptions = {}): Promise<SafeResponse> {
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw new FetchRefused("That isn't a URL."); }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(url);
      const res = await fetch(url, { method, body, redirect: "manual", signal: controller.signal, headers: { "user-agent": BROWSER_UA, accept, "accept-language": "en-US,en;q=0.9", ...(body ? { "content-type": "application/json" } : {}), ...headers } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        if (hop === MAX_REDIRECTS) throw new FetchRefused("Too many redirects.", 422);
        url = new URL(res.headers.get("location")!, url);
        continue;
      }
      const contentType = res.headers.get("content-type") ?? "";
      let text = "", truncated = false;
      if (res.body) {
        const reader = res.body.getReader(); const decoder = new TextDecoder(); let size = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) { truncated = true; await reader.cancel(); break; }
          text += decoder.decode(value, { stream: true });
        }
      }
      return { status: res.status, finalUrl: url.toString(), contentType, text, truncated };
    }
    throw new FetchRefused("Too many redirects.", 422);
  } catch (e) {
    if (e instanceof FetchRefused) throw e;
    if ((e as Error)?.name === "AbortError") throw new FetchRefused(`${url.hostname} didn't answer within ${Math.round(timeoutMs / 1000)} s.`, 504);
    throw new FetchRefused(`Couldn't reach ${url.hostname}: ${e instanceof Error ? e.message : "network error"}`, 502);
  } finally { clearTimeout(timer); }
}

export async function safeFetchJson<T = unknown>(input: string, opts?: Omit<SafeFetchOptions, "accept">): Promise<{ status: number; json: T | null; finalUrl: string }> {
  const r = await safeFetch(input, { ...opts, accept: "application/json" });
  let json: T | null = null;
  try { json = JSON.parse(r.text) as T; } catch { json = null; }
  return { status: r.status, json, finalUrl: r.finalUrl };
}
