// The popup: who you are, what this page is, what to do with it. It renders what the background says and nothing else.

import { ext } from "../shared/browser";
import type { Captured, Request, ReplyFor, SessionState } from "../shared/messages";
import type { CaptureJob, CaptureListing, CapturePosting, CaptureResult, InboxItem, MeResponse } from "../../../lib/extension/contract";
import { companyFromHost, urlKey } from "../../../lib/extension/inbox";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const main = $("main");
const send = <R extends Request>(req: R) => ext.runtime.sendMessage(req) as Promise<ReplyFor<R>>;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const fmtDate = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
/** The member's calendar day, not UTC's — the row's `stateAt` should match what Today shows them. */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

let session: SessionState | null = null;
let me: MeResponse | null = null;
const onTracker = (url: string) => me?.tracker.find((t) => t.key === urlKey(url))?.id ?? null;
const rowPath = (id: string) => `/pipeline/tracker?open=${encodeURIComponent(id)}`;
const rowHref = (id: string) => `${session?.appOrigin ?? ""}${rowPath(id)}`;

async function boot() {
  const s = await send({ type: "state" });
  if (!s.ok) return render(`<p class="error">${esc(s.error)}</p>`);
  session = s.value;
  $("version").textContent = `v${session.version}`;
  $<HTMLAnchorElement>("open-app").href = `${session.appOrigin}/today`;
  $("who").textContent = session.email ?? "";
  if (!session.signedIn) return renderSignedOut();
  const dc = $<HTMLAnchorElement>("disconnect"); dc.hidden = false;
  dc.addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "signout" }); session = { ...session!, signedIn: false, email: null }; $("who").textContent = ""; dc.hidden = true; renderSignedOut(); });
  await captureCurrent();
}

function render(html: string) { main.innerHTML = html; }

function renderSignedOut() {
  render(`<div class="card"><h1>Connect to your account</h1>
    <p class="muted">${session?.connecting ? "A connect tab is open — finish there, then come back." : "Opens JobHackers in a tab. Sign in if you need to, say yes once, done."}</p>
    <div class="actions"><button id="connect" class="primary">${session?.connecting ? "Open the connect page again" : "Connect"}</button></div></div>`);
  $("connect").addEventListener("click", async () => { await send({ type: "connect" }); window.close(); });
}

async function captureCurrent() {
  render(`<p class="pulse">Reading this page…</p>`);
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return render(`<p class="muted">No page to read.</p>`);
  const r = await send({ type: "capture", tabId: tab.id });
  if (!r.ok) {
    if (r.code === "signed_out") { session = { ...session!, signedIn: false }; return renderSignedOut(); }
    render(`<div class="card"><p class="error">${esc(r.error)}</p>${r.code === "unsupported_page" ? `<p class="muted small">Open a careers page or a job posting, then click the icon.</p>` : `<div class="actions"><button id="retry" class="sm">Try again</button></div>`}</div>`);
    document.getElementById("retry")?.addEventListener("click", captureCurrent);
    return;
  }
  const c: Captured = r.value;
  me = c.me;
  if (me.email) $("who").textContent = me.email;
  renderResult(c.result);
}

function renderResult(r: CaptureResult) {
  if (r.kind === "posting") return renderPosting(r);
  if (r.kind === "listing") return renderListing(r);
  render(`<div class="card"><h1>${esc(r.title || "This page")}</h1><p class="muted">Nothing to keep here — ${esc(r.reason)}.</p>${r.listingUrl ? `<p class="muted small">This site's job list is behind <a href="${esc(r.listingUrl)}">${esc(r.listingLabel || "its search page")}</a> — open that and click again.</p>` : `<p class="muted small">Open a posting or a careers list and click again.</p>`}</div>`);
}

const itemFromPosting = (r: CapturePosting): InboxItem => ({ url: r.posting.finalUrl || r.url, title: r.posting.title || "Untitled posting", company: r.posting.company || companyFromHost(r.url), location: r.posting.location, postedAt: r.posting.postedAt, text: r.posting.text, liveness: r.posting.liveness });
const itemFromJob = (r: CaptureListing, j: CaptureJob): InboxItem => ({ url: j.url, title: j.title, company: r.board?.slug && !/\//.test(r.board.slug) ? r.board.slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : companyFromHost(r.url), location: j.location, postedAt: j.postedAt });

/** Puts items in the inbox; returns the ids by URL (added or already there). */
async function toInbox(items: InboxItem[]): Promise<Map<string, string> | string> {
  const r = await send({ type: "inbox", items, today: today() });
  if (!r.ok) return r.error;
  const ids = new Map<string, string>();
  for (const x of [...r.value.added, ...r.value.existing]) ids.set(x.url, x.id);
  // Keep the popup's own picture current: those URLs are on the tracker now.
  if (me) me = { ...me, tracker: [...me.tracker, ...[...ids].map(([url, id]) => ({ key: urlKey(url), id }))] };
  return ids;
}

function renderPosting(r: CapturePosting) {
  const p = r.posting;
  const live = p.liveness.result;
  const facts = [p.company, p.location, p.postedAt ? `posted ${fmtDate(p.postedAt)}` : "", p.closesAt ? `closes ${fmtDate(p.closesAt)}` : ""].filter(Boolean).join(" · ");
  const sure = r.confidence === "high" ? "" : r.confidence === "medium" ? `<p class="muted small">Looks like a posting from its address; check the title before you keep it.</p>` : `<p class="muted small">This may not be a job posting — keep it only if it is.</p>`;
  const have = onTracker(p.finalUrl || r.url);
  const actions = have
    ? `<p class="muted small">Already on your tracker.</p><div class="actions"><a class="btn primary" href="${esc(rowHref(have))}" target="_blank" rel="noopener">Open the row</a></div>`
    : `<div class="actions"><button id="inbox" class="primary">Inbox</button><button id="evaluate">Evaluate</button></div><p id="status" class="muted small"></p>`;
  render(`<div class="card">
    <h1>${esc(p.title || "Untitled posting")}</h1>
    ${facts ? `<p class="muted">${esc(facts)}</p>` : ""}
    <p><span class="badge ${live}">${live === "active" ? "Open" : live === "closed" ? "Closed" : "Unsure"}</span> <span class="muted small">${esc(p.liveness.evidence)}</span></p>
    ${sure}${actions}
  </div>
  ${p.note ? `<p class="muted small">${esc(p.note)}</p>` : ""}`);
  if (have) return;
  const item = itemFromPosting(r);
  const busy = (on: boolean) => { for (const id of ["inbox", "evaluate"]) ($(id) as HTMLButtonElement).disabled = on; };
  $("inbox").addEventListener("click", async () => {
    busy(true); $("status").textContent = "Adding…";
    const ids = await toInbox([item]);
    if (typeof ids === "string") { busy(false); $("status").innerHTML = `<span class="error">${esc(ids)}</span>`; return; }
    const id = ids.get(item.url)!;
    $("status").innerHTML = `In your inbox as <em>Discovered</em>. <a href="${esc(rowHref(id))}" target="_blank" rel="noopener">Open the row</a>`;
  });
  $("evaluate").addEventListener("click", async () => {
    busy(true); $("status").textContent = "Adding, then opening JobHackers…";
    const ids = await toInbox([item]);
    if (typeof ids === "string") { busy(false); $("status").innerHTML = `<span class="error">${esc(ids)}</span>`; return; }
    await send({ type: "open", path: rowPath(ids.get(item.url)!) });
    window.close();
  });
}

function renderListing(r: CaptureListing) {
  const shown = r.jobs.slice(0, 60);
  const row = (j: CaptureJob, i: number) => {
    const have = onTracker(j.url);
    const meta = [j.location, j.postedAt ? `posted ${fmtDate(j.postedAt)}` : ""].filter(Boolean).join(" · ");
    const action = have ? `<a href="${esc(rowHref(have))}" target="_blank" rel="noopener" class="muted small">On tracker</a>` : `<button class="sm" data-i="${i}">Inbox</button>`;
    return `<div class="row${j.matches ? "" : " dim"}" data-row="${i}"><a href="${esc(j.url)}" target="_blank" rel="noopener"><span class="t">${esc(j.title)}</span>${meta ? `<br><span class="m">${esc(meta)}</span>` : ""}</a>${action}</div>`;
  };
  const fresh = shown.filter((j) => j.matches && !onTracker(j.url));
  const board = r.board ? `<p class="muted small">A ${esc(r.board.label)} board${me?.trackedCompanies.some((c) => urlKey(c.url).split("/")[0] === urlKey(r.url).split("/")[0]) ? " — already under your Target companies." : `. <button id="track" class="sm">Track this company</button> <span id="track-status"></span>`}</p>` : `<p class="muted small"><button id="track" class="sm">Track this careers page</button> <span id="track-status"></span></p>`;
  const kw = me && (me.keywords.include.length || me.keywords.exclude.length) ? `<p class="muted small">${r.matched} match your titles${me.keywords.include.length ? ` (${esc(me.keywords.include.join(" · "))})` : ""}.</p>` : `<p class="muted small">No title keywords yet — every role shows as a match. Set them under True North › Target roles.</p>`;
  render(`<div class="card">
    <h1>${esc(r.title || "Open roles")}</h1>
    <p class="muted">${r.total} role${r.total === 1 ? "" : "s"} on this page${r.next ? " · there's a next page" : ""}</p>
    ${kw}${board}
    ${fresh.length > 1 ? `<div class="actions"><button id="inbox-all" class="primary sm">Inbox all ${fresh.length} matching</button> <span id="all-status" class="muted small"></span></div>` : ""}
    ${shown.map(row).join("") || `<p class="muted small">No posting links read on this page yet.</p>`}
    ${r.jobs.length > shown.length ? `<p class="muted small">…and ${r.jobs.length - shown.length} more.</p>` : ""}
  </div>`);

  const markDone = (i: number, id: string) => { const el = main.querySelector<HTMLElement>(`[data-row="${i}"] button`); if (el) el.outerHTML = `<a href="${esc(rowHref(id))}" target="_blank" rel="noopener" class="muted small">In inbox</a>`; };
  main.querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => b.addEventListener("click", async () => {
    const i = Number(b.dataset.i); const j = shown[i]; b.disabled = true; b.textContent = "Adding…";
    const ids = await toInbox([itemFromJob(r, j)]);
    if (typeof ids === "string") { b.disabled = false; b.textContent = "Inbox"; b.title = ids; return; }
    markDone(i, ids.get(j.url)!);
  }));
  document.getElementById("inbox-all")?.addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement; b.disabled = true; $("all-status").textContent = "Adding…";
    const ids = await toInbox(fresh.map((j) => itemFromJob(r, j)));
    if (typeof ids === "string") { b.disabled = false; $("all-status").innerHTML = `<span class="error">${esc(ids)}</span>`; return; }
    shown.forEach((j, i) => { const id = ids.get(j.url); if (id) markDone(i, id); });
    $("all-status").textContent = `${ids.size} in your inbox.`;
  });
  document.getElementById("track")?.addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement; b.disabled = true;
    const name = r.board?.slug && !/\//.test(r.board.slug) ? r.board.slug : companyFromHost(r.url);
    const t = await send({ type: "track", name, url: r.url });
    $("track-status").innerHTML = !t.ok ? `<span class="error">${esc(t.error)}</span>` : t.value.added ? `Tracked as <em>${esc(t.value.line)}</em> — Discover will scan it.` : "Already under your Target companies.";
    if (!t.ok) b.disabled = false; else b.remove();
  });
}

boot().catch((e) => render(`<p class="error">${esc(e instanceof Error ? e.message : String(e))}</p>`));
