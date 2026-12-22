// The contract between the browser extension (and the PWA share target) and the app's API.
// Everything the extension sends or receives is typed here; the extension imports this file and nothing else
// from the app. Bump CONTRACT_VERSION when a shape changes incompatibly; raise EXTENSION_MIN_VERSION when an
// old build must stop calling (the server answers 426 and the extension shows "update me").

import type { Ats } from "../posting/ats";
import type { BoardJob } from "../posting/ats";
import type { PostingFetch } from "../posting/posting";
import type { ArchetypeFit, SearchArchetype } from "../search/archetypes";
export type { ArchetypeFit, SearchArchetype } from "../search/archetypes";

export const CONTRACT_VERSION = 1 as const;
export const EXTENSION_MIN_VERSION = "0.1.0";
export const HEADER_EXTENSION_VERSION = "x-jh-extension-version";
/** The rendered DOM of a careers page, as the browser hands it over. Postings run 100–600 KB; this is headroom, not a target. */
export const CAPTURE_HTML_MAX_BYTES = 2 * 1024 * 1024;

/** What the browser sends: the page it is on, as rendered. `include`/`exclude` are the member's title keywords and `archetypes` their archetypes as read from their words (MeResponse), when the extension has them. */
export interface CaptureRequest {
  url: string;
  /** The page as rendered, from the extension. Absent from the share target: the server fetches the page itself (and can't get past script-drawn lists or bot walls — the extension can). */
  html?: string;
  /** document.title — a fallback when the HTML has none. */
  title?: string;
  include?: string[];
  exclude?: string[];
  archetypes?: SearchArchetype[];
}

export type CaptureConfidence = "high" | "medium" | "low";
/** A listing row: whether its title passes, and — when an archetype matched it — which one and how close. */
export interface CaptureJob extends BoardJob { matches: boolean; archetype?: string; fit?: ArchetypeFit }
export interface CaptureBoard { ats: Ats; label: string; slug: string; listUrl: string }

interface CaptureBase { v: typeof CONTRACT_VERSION; url: string; capturedAt: string }
/** One posting. `high`: the ATS or the page's own JobPosting data says so. `medium`: the URL has a posting's shape. `low`: a page with text, nothing more. */
export interface CapturePosting extends CaptureBase { kind: "posting"; confidence: CaptureConfidence; posting: PostingFetch }
/** A page listing postings — a board, a search, a careers index. `board` is set when it is a known ATS feed Discover could scan. */
export interface CaptureListing extends CaptureBase { kind: "listing"; board: CaptureBoard | null; jobs: CaptureJob[]; total: number; matched: number; next: string | null; title: string }
/** Nothing to keep. */
export interface CaptureNone extends CaptureBase { kind: "none"; reason: string; title: string; /** Where this site keeps its job list, when the page links to one — "open that and click again". */ listingUrl?: string; listingLabel?: string }
export type CaptureResult = CapturePosting | CaptureListing | CaptureNone;

/** The 426 body. */
export interface UpgradeRequired { error: "upgrade_required"; minVersion: string; yours: string }

/** "1.2.10" ≥ "1.2.9" — numeric by segment; a missing segment is 0; anything non-numeric compares as 0. */
export function versionAtLeast(version: string, min: string): boolean {
  const seg = (s: string) => s.trim().replace(/^v/i, "").split(".").map((x) => { const n = parseInt(x, 10); return Number.isFinite(n) ? n : 0; });
  const a = seg(version), b = seg(min);
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] ?? 0, y = b[i] ?? 0; if (x !== y) return x > y; }
  return true;
}

// ---- Connecting the extension to a member's account ----
// The extension opens CONNECT_PATH?state=<nonce>&browser=…&version=… in a normal tab. The page, once the member is
// signed in and has said yes, asks /api/extension/token for a Firebase custom token minted for that member and posts
// a ConnectMessage to its own window; the extension's content script (allowed on that one path only) relays it to the
// background, which signs in with it. The custom token lives an hour and is spent at once; the extension then holds an
// ordinary refreshable session, revocable like any other. The `ext` claim rides on every ID token it mints afterwards.

export const CONNECT_PATH = "/extension/connect";
export const CONNECT_MESSAGE_TYPE = "jobhackers:extension:connected";

export interface TokenRequest { state: string; client?: { browser?: string; version?: string; userAgent?: string } }
export interface TokenResponse { v: typeof CONTRACT_VERSION; state: string; customToken: string; uid: string; email: string | null; expiresInSeconds: number }

/** Posted by the connect page to window — same origin — for the content script. */
export interface ConnectMessage { type: typeof CONNECT_MESSAGE_TYPE; v: typeof CONTRACT_VERSION; state: string; customToken: string; uid: string; email: string | null }

export function isConnectMessage(v: unknown): v is ConnectMessage {
  const m = v as Partial<ConnectMessage> | null;
  return !!m && typeof m === "object" && m.type === CONNECT_MESSAGE_TYPE && m.v === CONTRACT_VERSION
    && typeof m.state === "string" && m.state.length > 0 && typeof m.customToken === "string" && m.customToken.length > 0 && typeof m.uid === "string" && m.uid.length > 0;
}

/** The nonce the extension generates — long enough to be unguessable, short enough for a URL; anything else is refused. */
export const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;

// ---- What the extension reads and writes on the member's behalf ----
// Reads go through /api/extension/me (one GET per popup open); writes through /api/extension/inbox and
// /api/extension/track-company. The extension never touches Firestore: one place validates, dedupes, and can change
// the schema later without a store release.

import type { Liveness } from "../posting/liveness";

/** The member, as the popup needs them: title keywords and archetypes for the listing filter, what is already on the tracker, the companies they track. */
export interface MeResponse {
  v: typeof CONTRACT_VERSION;
  email: string | null;
  keywords: { include: string[]; exclude: string[] };
  /** Targets › Target roles › Role archetypes, as the AI read them — what listing titles are matched against, with the keywords on top. */
  archetypes?: SearchArchetype[];
  /** Normalised URL keys (see `urlKey`) of every tracker row that has a URL, with the row's id — so the popup can say "on your tracker" and open it. */
  tracker: { key: string; id: string }[];
  trackedCompanies: { name: string; url: string }[];
  /** The pre-Portals Watchlist, until the Portals page folds it into Tracked companies — careers pages without a company line. */
  watchlist: string[];
}

/** One role to put in the inbox — from a posting (with its text and verdict) or a listing row (title and URL). */
export interface InboxItem {
  url: string; title: string; company?: string; location?: string; postedAt?: string | null;
  /** The posting's text, when the page was one posting — archived on the row as `jd`, ready to evaluate. */
  text?: string;
  liveness?: Liveness;
}
export type CaptureVia = "extension" | "share";
export interface InboxRequest { items: InboxItem[]; /** The member's local calendar day, YYYY-MM-DD — the row's `stateAt`. */ today?: string; /** What captured it — the row's `source`. Default "extension". */ via?: CaptureVia }
export interface InboxResponse { v: typeof CONTRACT_VERSION; added: { url: string; id: string }[]; existing: { url: string; id: string }[] }

export interface TrackCompanyRequest { name: string; url: string }
export interface TrackCompanyResponse { v: typeof CONTRACT_VERSION; added: boolean; line: string }

export const INBOX_MAX_ITEMS = 50;

/** `users/{uid}/extension/connection` — written by /api/extension/token, stamped by /me and /disconnect. Connected ⇔ connectedAt > (revokedAt ?? 0). */
export interface ExtensionConnection { connectedAt: number; lastSeenAt?: number; revokedAt?: number; browser?: string; version?: string; userAgent?: string }
export const isConnected = (c: ExtensionConnection | null | undefined): boolean => !!c && c.connectedAt > (c.revokedAt ?? 0);

// ---- Scanning in the member's browser — career-ops' Playwright read, done by the extension ----
// Discover (or the popup, or a nightly alarm) asks the extension to read a set of careers pages the way a person
// would: open each in a hidden tab, wait for the list to stop changing, snapshot, follow "next" a few times, and hand
// every page to /api/capture — the same classification as a click. The server never fetches; the member's own
// browser does, with their own session. Nothing is written until the member confirms into the inbox.

export interface ScanBoard { name: string; url: string }
export interface ScanRequest {
  boards: ScanBoard[];
  include: string[]; exclude: string[];
  archetypes?: SearchArchetype[];
  /** Pages to follow per board, counting the first. Default SCAN_DEFAULTS.maxPages. */
  maxPages?: number;
}
export type ScanBoardStatus =
  | "queued"
  /** Waiting on the member's OK to read this site (optional host permission not granted). */
  | "permission"
  | "opening" | "reading" | "paging"
  | "ok" | "error" | "cancelled";
export interface ScanBoardResult {
  name: string; url: string; status: ScanBoardStatus;
  /** Pages read, the URL the last one settled on, and how it was read. */
  pages: number; finalUrl: string | null; board: CaptureBoard | null;
  total: number; matched: number; jobs: CaptureJob[];
  /** A note for the member — which hop was followed, why it stopped. */
  note?: string; error?: string;
  /** Set when the board was read through its public API by the server rather than scraped in a tab: who read it. */
  api?: { label: string; provider?: string };
}
export interface ScanProgress {
  id: string; startedAt: string; finishedAt: string | null;
  boards: ScanBoardResult[];
  /** Origins the member still has to allow before those boards can be read — the popup asks for them in one go. */
  needsPermission: string[];
}
export const SCAN_DEFAULTS = {
  maxPages: 5, maxBoards: 40, parallel: 2,
  /** Per page: navigation plus settle. */
  pageTimeoutMs: 20_000,
  /** The list is "settled" when the DOM has been quiet this long. */
  quietMs: 1_500,
  /** …or when this much time has passed since the page loaded, quiet or not. */
  settleMaxMs: 8_000,
  /** Between pages of one board, so a site sees a reader, not a crawler. */
  pausePerPageMs: 800,
} as const;

// ---- Public ATS feeds, read by the server for the extension's scan ----
// A careers page on Greenhouse, Lever, Ashby, Workday — or any of the vendors career-ops' providers read — has a public
// JSON feed: faster, complete (no page limit), with posting dates, and no bot wall. The rule: a board the app can read
// through a feed is never scraped. The extension hands every board to /api/extension/read-boards before it opens a
// single tab; the server finds the feed by the URL, the page's HTML or the company's name, and only what it "skip"s is
// read in a tab. A page that draws its embedded board by script (so only the browser sees it — a capture's `board`)
// goes back the same way, by the board's API address. A failed feed read is reported, not scraped around.

export interface ApiReadBoard {
  name: string; url: string;
  /** A board the page embedded, as capture reported it — read by its `listUrl` instead of `url`. */
  board?: CaptureBoard;
}
export interface ApiReadRequest { boards: ApiReadBoard[]; include: string[]; exclude: string[]; archetypes?: SearchArchetype[] }
export type ApiReadResult =
  /** Read: every open role (up to API_READ_MAX_JOBS, newest first), each marked whether its title passes. */
  | { status: "ok"; label: string; provider?: string; board: CaptureBoard | null; total: number; matched: number; jobs: CaptureJob[]; /** How the feed was found when the URL wasn't one: "embedded on the page" · "found by name". */ note?: string }
  /** No public feed could be found for this URL, by its address, the page's HTML or the company's name — the browser reads it. */
  | { status: "skip" }
  /** A feed claims it but the read failed. Final: a board with a feed is never scraped instead. */
  | { status: "error"; label: string; error: string };
export interface ApiReadResponse { v: typeof CONTRACT_VERSION; results: ApiReadResult[] }
export const API_READ_MAX_JOBS = 300;

// ---- The app page ↔ extension bridge ----
// The extension's content script runs on the app's own pages (host permission the extension already has). A page posts
// a request envelope to its window; the content script relays it to the background and posts the reply back under the
// same id. On load the content script also says hello, so Discover can offer "Scan in browser" the moment it's there.
// Only these request types cross the bridge — a page can start and watch a scan, nothing else.

export const BRIDGE_HELLO = "jobhackers:extension:hello";
export const BRIDGE_REQUEST = "jobhackers:extension:request";
export const BRIDGE_REPLY = "jobhackers:extension:reply";

export type BridgeRequest = { type: "ping" } | { type: "scan"; request: ScanRequest } | { type: "scan-status" } | { type: "scan-cancel" } | { type: "read-postings"; urls: string[] } | { type: "apply-start"; target: ApplyTarget };

// ---- Postings the server can't fetch, read by the browser before triage ----
// Some sites challenge requests from our servers (SEEK, behind Cloudflare) but not a member's browser. Before Discover
// sends such roles to triage, it asks the extension to read each ad — a plain fetch from the background, only on an
// origin the member already allowed — and hand it to /api/capture; the posting's text then rides to triage as its `jd`.
// A failure is reported per URL; nothing is retried around a wall.
/** Ads one read-postings request may ask for. */
export const READ_POSTINGS_MAX = 10;
/** The first extension version that answers read-postings. */
export const READ_POSTINGS_SINCE = "0.2.0";
export type ReadPostingResult = { url: string; ok: true; text: string } | { url: string; ok: false; error: string };
export interface BridgePing { version: string; signedIn: boolean; email: string | null }
export type BridgeReply<T = unknown> = { ok: true; value: T } | { ok: false; error: string };

export interface BridgeHello { type: typeof BRIDGE_HELLO; v: typeof CONTRACT_VERSION; version: string }
export interface BridgeRequestEnvelope { type: typeof BRIDGE_REQUEST; v: typeof CONTRACT_VERSION; id: string; request: BridgeRequest }
export interface BridgeReplyEnvelope { type: typeof BRIDGE_REPLY; v: typeof CONTRACT_VERSION; id: string; reply: BridgeReply }

const BRIDGE_TYPES = new Set<BridgeRequest["type"]>(["ping", "scan", "scan-status", "scan-cancel", "read-postings", "apply-start"]);
export function isBridgeRequest(v: unknown): v is BridgeRequestEnvelope {
  const m = v as Partial<BridgeRequestEnvelope> | null;
  return !!m && typeof m === "object" && m.type === BRIDGE_REQUEST && m.v === CONTRACT_VERSION && typeof m.id === "string" && !!m.id && !!m.request && typeof m.request === "object" && BRIDGE_TYPES.has((m.request as BridgeRequest).type);
}
export function isBridgeReply(v: unknown): v is BridgeReplyEnvelope {
  const m = v as Partial<BridgeReplyEnvelope> | null;
  return !!m && typeof m === "object" && m.type === BRIDGE_REPLY && m.v === CONTRACT_VERSION && typeof m.id === "string" && !!m.reply && typeof m.reply === "object" && typeof (m.reply as BridgeReply).ok === "boolean";
}
export function isBridgeHello(v: unknown): v is BridgeHello {
  const m = v as Partial<BridgeHello> | null;
  return !!m && typeof m === "object" && m.type === BRIDGE_HELLO && m.v === CONTRACT_VERSION && typeof m.version === "string";
}

// ---- Filling an application form in the member's own tab — career-ops' web apply, done by the extension ----
// career-ops opens the form in a browser it launched, reads the fields, drafts an answer per field, fills them and
// hands the window to the person, who submits. Here the browser is the member's: the Application kit names the role
// (apply-start, over the bridge) and opens the posting; on the form, the member clicks the icon. The extension reads
// the fields (career-ops' own extractor, injected), /api/extension/apply/prefill drafts and gates the answers, the
// member reviews them in the popup, /api/extension/apply/gate gates what is about to be typed, and the extension types
// it, and attaches the role's CV PDF to the résumé field (career-ops' fillSession does the same; no other file field is
// touched). It never presses Submit, never presses Enter, never ticks a consent box, never types into a password field.

import type { ApplyField } from "../apply/careerops/extract.generated";
export type { ApplyField } from "../apply/careerops/extract.generated";

/** The first extension version that fills forms. */
export const APPLY_SINCE = "0.3.0";
/** How long a role named from the Application kit waits for its form. */
export const APPLY_PENDING_TTL_MS = 12 * 60 * 60 * 1000;

/** The role a form is being filled for — a tracker row. */
export interface ApplyTarget { applicationId: string; company: string; role: string; url: string }
export function isApplyTarget(v: unknown): v is ApplyTarget {
  const t = v as Partial<ApplyTarget> | null;
  return !!t && typeof t === "object" && typeof t.applicationId === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(t.applicationId)
    && typeof t.company === "string" && typeof t.role === "string" && typeof t.url === "string" && /^https?:\/\//i.test(t.url) && t.url.length <= 2000;
}

/** One drafted answer. `needs_confirmation`: the member must look — blank ones are theirs to answer. */
export interface ApplyAnswer { value: string; needs_confirmation: boolean; reason?: string }
export interface ApplyPrefillRequest { applicationId: string; title: string; url: string; fields: ApplyField[] }
export interface ApplyPrefillResponse {
  v: typeof CONTRACT_VERSION; company: string; role: string;
  answers: Record<string, ApplyAnswer>;
  /** The model's answer was cut short and recovered: some fields may be missing. */
  truncated: boolean;
  /** Which CV the experience answers were drafted from: the row's tailored CV, or cv.md when there is none. */
  cv: "tailored" | "master";
  /** The role has a CV PDF (the kit's CV PDF was built): the extension can attach it to the form's résumé field. */
  cvPdf: boolean;
}
/** A file field's answer when the member wants the role's CV PDF attached to it. Only a résumé / CV field can carry it. */
export const APPLY_ATTACH_CV = "attach";
/** The header /api/extension/apply/cv names the uploaded file in — what the employer sees. */
export const HEADER_CV_FILE_NAME = "x-cv-file-name";
export interface ApplyGateRequest { fields: ApplyField[]; answers: Record<string, string>; /** Field ids the member typed into: their word stands. */ edited: string[]; /** The role the form is for, so the answer library can say where an answer came from. Older extensions do not send it. */ applicationId?: string }
export interface ApplyGateResponse { v: typeof CONTRACT_VERSION; answers: Record<string, string>; /** Ids whose value was withheld: the profile doesn't state it and the member didn't type it. */ blanked: string[] }

/** One field after the fill: did the value land. */
export interface ApplyFillStep { fieldId: string; label: string; ok: boolean; note?: string }
export interface ApplyFillResult { steps: ApplyFillStep[]; /** The page moved while filling — it should not; the member is told. */ navigated: boolean; blanked: string[] }

/** A form, read and drafted, kept by the background while the member reviews it (the popup closes when they click the page). */
export interface ApplySession {
  target: ApplyTarget; tabId: number; frameId: number; title: string; url: string;
  fields: ApplyField[]; answers: Record<string, ApplyAnswer>; edited: string[];
  truncated: boolean; cv: "tailored" | "master"; cvPdf: boolean; readAt: string;
  result?: ApplyFillResult;
}
