// The background: holds the session, opens the connect page, snapshots the page the member is on (with their click —
// activeTab — never on its own), and talks to the API. The popup and the connect content script only send messages.

import { ext, APP_ORIGIN, VERSION, BROWSER } from "../shared/browser";
import { CONNECT_PATH, STATE_RE, isConnectMessage } from "../../../lib/extension/contract";
import { fail, ok, type Request, type ReplyFor, type SessionState } from "../shared/messages";
import { currentUser, signInWithConnectToken, signOut } from "./auth";
import { ApiError, capture, inbox, keepScan, me, trackCompany } from "./api";
import { freshJobs, runScan } from "./scan";
import { SCHEDULE_ALARM, badgeText, boardsFromMe, nextRunAt, normalizeSchedule, shouldCatchUp, type ScheduleSettings } from "./schedule";
import type { ScheduleState } from "../shared/messages";
import { browserDriver } from "./scanDriver";
import { readPostings, fetchPage } from "./readPostings";
import { applyState, clearApply, editAnswer, fillForm, readForm, startApply } from "./apply";
import type { ScanProgress, ScanRequest } from "../../../lib/extension/contract";

const PENDING_KEY = "connect.pending";
const PENDING_TTL_MS = 10 * 60 * 1000;
interface Pending { state: string; at: number }

function nonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function pending(): Promise<Pending | null> {
  const v = (await ext.storage.local.get(PENDING_KEY))[PENDING_KEY] as Pending | undefined;
  return v && Date.now() - v.at < PENDING_TTL_MS ? v : null;
}

async function state(): Promise<SessionState> {
  const u = await currentUser();
  return { version: VERSION, appOrigin: APP_ORIGIN, signedIn: !!u, email: u?.email ?? null, connecting: !!(await pending()) };
}

async function openConnect() {
  const state = nonce();
  await ext.storage.local.set({ [PENDING_KEY]: { state, at: Date.now() } satisfies Pending });
  const url = new URL(`${APP_ORIGIN}${CONNECT_PATH}`);
  url.searchParams.set("state", state); url.searchParams.set("browser", BROWSER); url.searchParams.set("version", VERSION);
  await ext.tabs.create({ url: url.href });
}

/** The connect page said yes: the code must be the one we issued, and the message must be whole. */
async function finishConnect(message: unknown, sender: chrome.runtime.MessageSender) {
  if (!isConnectMessage(message)) throw new Error("The connect page sent something we don't recognise.");
  if (!sender.url || new URL(sender.url).origin !== APP_ORIGIN) throw new Error("The connect message didn't come from JobHackers.");
  const p = await pending();
  if (!p || p.state !== message.state || !STATE_RE.test(message.state)) throw new Error("That connect code has expired — click Connect again.");
  const user = await signInWithConnectToken(message.customToken);
  await ext.storage.local.remove(PENDING_KEY);
  return { email: user.email ?? message.email };
}

/** The page as the member sees it. Runs inside the tab; must be self-contained (it is serialised). */
function snapshot() { return { url: location.href, html: document.documentElement.outerHTML, title: document.title }; }

async function captureTab(tabId: number) {
  const tab = await ext.tabs.get(tabId);
  if (!tab.url || !/^https?:/.test(tab.url)) throw new ApiError("This isn't a web page we can read.", "unsupported_page", 0);
  if (new URL(tab.url).origin === APP_ORIGIN) throw new ApiError("That's JobHackers itself.", "unsupported_page", 0);
  // The member's keywords, archetypes and tracker come with the page: the listing is filtered by their titles, and the
  // popup can say which roles are already on the tracker.
  const [[r], who] = await Promise.all([ext.scripting.executeScript({ target: { tabId }, func: snapshot }), me()]);
  const page = r?.result as ReturnType<typeof snapshot> | undefined;
  if (!page?.html) throw new ApiError("Couldn't read this page — the browser doesn't let extensions read it.", "unsupported_page", 0);
  const result = await capture({ url: page.url, html: page.html, title: page.title, include: who.keywords.include, exclude: who.keywords.exclude, archetypes: who.archetypes });
  return { result, me: who };
}

// ---- Scanning: one at a time; the latest progress stays for the popup to show, in memory and in storage ----
const SCAN_KEY = "scan.last";
let scanning: { progress: ScanProgress; abort: AbortController; done: Promise<ScanProgress> } | null = null;
async function startScan(request: ScanRequest, gesture: boolean): Promise<ScanProgress> { return (await beginScan(request, gesture)).progress; }
/** Starts a scan (or joins the running one) and hands back its progress now and its completion later. */
async function beginScan(request: ScanRequest, gesture: boolean): Promise<{ progress: ScanProgress; done: Promise<ScanProgress> }> {
  if (scanning) return { progress: scanning.progress, done: scanning.done };
  const abort = new AbortController();
  const driver = browserDriver({ gesture });
  let latest: ScanProgress | null = null;
  const run = runScan(request, driver, { signal: abort.signal, onProgress: (p) => { latest = p; if (scanning) scanning.progress = p; void ext.storage.local.set({ [SCAN_KEY]: p }); } });
  // The first report arrives synchronously from runScan's permission pass; hold the handle until then.
  // A service worker idles out after ~30 s without events; a page that takes a while to settle is one such gap.
  // Touching an extension API resets the clock, so keep touching it while the scan runs.
  const keepAlive = setInterval(() => { void ext.runtime.getPlatformInfo(); }, 20_000);
  // Finished: kept locally for the popup, and sent to the app as the member's latest Discover result (best effort — a
  // failed send loses nothing the popup can't still show).
  const done = run.then(async (p) => { scanning = null; await ext.storage.local.set({ [SCAN_KEY]: p }); void keepScan(p).catch(() => { /* kept locally anyway */ }); return p; }).finally(() => clearInterval(keepAlive));
  done.catch(() => { scanning = null; });
  scanning = { progress: latest ?? { id: "", startedAt: new Date().toISOString(), finishedAt: null, boards: request.boards.map((b) => ({ ...b, status: "queued" as const, pages: 0, finalUrl: null, board: null, total: 0, matched: 0, jobs: [] })), needsPermission: [] }, abort, done };
  return { progress: scanning.progress, done };
}
async function scanStatus(): Promise<ScanProgress | null> {
  if (scanning) return scanning.progress;
  const stored = (await ext.storage.local.get(SCAN_KEY))[SCAN_KEY] as ScanProgress | undefined;
  if (!stored) return null;
  // Unfinished in storage but nothing running here: the worker was restarted mid-scan. Close it out honestly.
  if (!stored.finishedAt) {
    for (const b of stored.boards) if (!["ok", "error", "permission", "cancelled"].includes(b.status)) { b.status = "cancelled"; b.error = "the browser suspended the extension mid-scan — scan again"; }
    stored.finishedAt = new Date().toISOString();
    await ext.storage.local.set({ [SCAN_KEY]: stored });
  }
  return stored;
}

// ---- The daily scan: an alarm while the browser is open, a badge with what's new, cleared when the member looks ----
const SCHEDULE_KEY = "schedule";
async function getSchedule(): Promise<ScheduleSettings> { return normalizeSchedule((await ext.storage.local.get(SCHEDULE_KEY))[SCHEDULE_KEY]); }
async function applySchedule(s: ScheduleSettings): Promise<ScheduleState> {
  await ext.storage.local.set({ [SCHEDULE_KEY]: s });
  await ext.alarms.clear(SCHEDULE_ALARM);
  if (!s.enabled) return { settings: s, nextRunAt: null };
  const when = nextRunAt(s.hour);
  await ext.alarms.create(SCHEDULE_ALARM, { when: when.getTime(), periodInMinutes: 24 * 60 });
  return { settings: s, nextRunAt: when.toISOString() };
}
async function scheduleState(): Promise<ScheduleState> {
  const s = await getSchedule();
  const a = s.enabled ? await ext.alarms.get(SCHEDULE_ALARM) : undefined;
  return { settings: s, nextRunAt: a ? new Date(a.scheduledTime).toISOString() : s.enabled ? nextRunAt(s.hour).toISOString() : null };
}
async function setBadge(n: number) {
  await ext.action.setBadgeBackgroundColor({ color: "#e12120" });
  await ext.action.setBadgeText({ text: badgeText(n) });
}
/** The scheduled scan: signed in, nothing running, boards from the member's profile — no permission prompts (no gesture). */
async function scheduledScan(): Promise<void> {
  if (scanning || !(await currentUser())) return;
  const who = await me().catch(() => null);
  if (!who) return;
  const boards = boardsFromMe(who);
  if (!boards.length) return;
  const { done } = await beginScan({ boards, include: who.keywords.include, exclude: who.keywords.exclude, archetypes: who.archetypes }, false);
  const p = await done.catch(() => null);
  if (!p) return;
  await setBadge(freshJobs(p, new Set(who.tracker.map((t) => t.key))).length);
}
ext.alarms.onAlarm.addListener((a) => { if (a.name === SCHEDULE_ALARM) void scheduledScan(); });
ext.runtime.onInstalled.addListener(() => { void getSchedule().then(applySchedule); });
// The browser was closed at the hour: alarms fire late, but to be sure, a stale last scan runs on startup.
ext.runtime.onStartup.addListener(async () => {
  const s = await getSchedule();
  await applySchedule(s);
  const last = await scanStatus();
  if (shouldCatchUp(last?.finishedAt, s.enabled)) void scheduledScan();
});

async function handle(req: Request, sender: chrome.runtime.MessageSender): Promise<ReplyFor<Request>> {
  try {
    switch (req.type) {
      case "state": return ok(await state());
      case "connect": await openConnect(); return ok({ opened: true as const });
      case "connected": return ok(await finishConnect(req.message, sender));
      case "signout": await signOut(); return ok(null);
      case "capture": return ok(await captureTab(req.tabId));
      case "inbox": return ok(await inbox({ items: req.items, today: req.today }));
      case "track": return ok(await trackCompany({ name: req.name, url: req.url }));
      case "open": await ext.tabs.create({ url: `${APP_ORIGIN}${req.path}` }); return ok(null);
      case "scan": return ok(await startScan(req.request, req.gesture));
      case "scan-status": { const p = await scanStatus(); if (p?.finishedAt) void setBadge(0); return ok(p); } // the member is looking — the badge has done its job
      case "scan-cancel": scanning?.abort.abort(); return ok(null);
      case "read-postings": return ok(await readPostings(req.urls, { hasPermission: (o) => ext.permissions.contains({ origins: [`${o}/*`] }), fetchHtml: fetchPage, capture }));
      case "capture-me": return ok(await me());
      case "schedule-get": return ok(await scheduleState());
      case "schedule-set": return ok(await applySchedule(normalizeSchedule(req.settings)));
      // Only the app's own page may name a role to fill a form for; the popup's messages carry no tab.
      case "apply-start": if (!sender.url || new URL(sender.url).origin !== APP_ORIGIN) return fail("Start from the Application kit in JobHackers."); return ok(await startApply(req.target));
      case "apply-state": return ok(await applyState(req.tabId));
      case "apply-read": return ok(await readForm(req.tabId));
      case "apply-edit": return ok(await editAnswer(req.tabId, req.fieldId, req.value));
      case "apply-fill": return ok(await fillForm(req.tabId));
      case "apply-clear": return ok(await clearApply());
    }
  } catch (e) {
    if (e instanceof ApiError) return fail(e.message, e.code);
    return fail(e instanceof Error ? e.message : "Something went wrong.");
  }
}

ext.runtime.onMessage.addListener((req: Request, sender, sendResponse) => {
  handle(req, sender).then(sendResponse);
  return true; // async reply
});
