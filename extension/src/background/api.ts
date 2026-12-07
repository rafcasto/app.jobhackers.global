// The app's API, from the background: bearer token from the session, the extension's version on every call, and the
// server's answers turned into the popup's failure codes (signed out · update me · the server said no).

import { APP_ORIGIN, VERSION } from "../shared/browser";
import { CAPTURE_HTML_MAX_BYTES, HEADER_EXTENSION_VERSION, type ApiReadRequest, type ApiReadResponse, type CaptureRequest, type CaptureResult, type InboxRequest, type InboxResponse, type MeResponse, type ScanProgress, type TrackCompanyRequest, type TrackCompanyResponse, type UpgradeRequired } from "../../../lib/extension/contract";
import { idToken, signOut } from "./auth";
import { trimPageHtml } from "../../../lib/posting/html";
import type { Failure } from "../shared/messages";

export class ApiError extends Error { constructor(message: string, public code: Failure["code"], public status: number) { super(message); } }

async function call<T>(path: string, body?: unknown, method: "GET" | "POST" = body === undefined ? "GET" : "POST"): Promise<T> {
  const token = await idToken();
  if (!token) throw new ApiError("Connect the extension to your JobHackers account first.", "signed_out", 401);
  let res: Response;
  try {
    res = await fetch(`${APP_ORIGIN}${path}`, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), authorization: `Bearer ${token}`, [HEADER_EXTENSION_VERSION]: VERSION }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError("Couldn't reach JobHackers — are you online?", "network", 0); }
  if (res.status === 426) { const u = (await res.json().catch(() => null)) as UpgradeRequired | null; throw new ApiError(`This extension (v${VERSION}) is out of date — update it to v${u?.minVersion ?? "the latest"} or newer.`, "upgrade", 426); }
  if (res.status === 401) { await signOut().catch(() => { /* nothing to drop */ }); throw new ApiError((await res.text().catch(() => "")) || "Your JobHackers session ended. Connect again.", "signed_out", 401); }
  if (!res.ok) throw new ApiError((await res.text().catch(() => "")) || `JobHackers answered ${res.status}.`, "server", res.status);
  return (await res.json()) as T;
}

export const me = () => call<MeResponse>("/api/extension/me");
/** The page goes over cut to what the server reads (trimPageHtml) — a rendered careers page can run past the limit on script state alone. */
export const capture = (req: CaptureRequest) => call<CaptureResult>("/api/capture", req.html === undefined ? req : { ...req, html: trimPageHtml(req.html, CAPTURE_HTML_MAX_BYTES) });
export const inbox = (req: InboxRequest) => call<InboxResponse>("/api/extension/inbox", req);
export const trackCompany = (req: TrackCompanyRequest) => call<TrackCompanyResponse>("/api/extension/track-company", req);
/** A finished scan, kept as the member's latest Discover result — so a daily scan's roles wait on the page, not only behind the badge. */
export const keepScan = (p: ScanProgress) => call<{ ok: true; savedAt: string }>("/api/extension/scan", p);
/** Boards with a public feed (Greenhouse, Lever, Ashby, Workday, …), read by the server through their APIs; the rest come back "skip" for a tab. */
export const readBoards = (req: ApiReadRequest) => call<ApiReadResponse>("/api/extension/read-boards", req);
