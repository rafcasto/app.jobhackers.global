// The popup: who you are, what this page is, what to do with it — and, under "My portals", the in-browser scan.
// It renders what the background says and nothing else.

import { ext } from "../shared/browser";
import type { Captured } from "../shared/messages";
import type { CaptureJob, CaptureListing, CapturePosting, CaptureResult, InboxItem } from "../../../lib/extension/contract";
import { companyFromHost, companyKey } from "../../../lib/extension/inbox";
import { $, archetypeTag, esc, fmtDate, onTracker, rowHref, rowPath, send, state, toInbox } from "./shared";
import { leaveScanView, renderScanView } from "./scanView";
import { renderApplyView } from "./applyView";

const main = $("main");
type View = "page" | "boards" | "apply";

async function boot() {
  const s = await send({ type: "state" });
  if (!s.ok) return render(`<p class="error">${esc(s.error)}</p>`);
  state.session = s.value;
  $("version").textContent = `v${state.session.version}`;
  $<HTMLAnchorElement>("open-app").href = `${state.session.appOrigin}/today`;
  $("who").textContent = state.session.email ?? "";
  if (!state.session.signedIn) return renderSignedOut();
  const dc = $<HTMLAnchorElement>("disconnect"); dc.hidden = false;
  dc.addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "signout" }); state.session = { ...state.session!, signedIn: false, email: null }; state.me = null; $("who").textContent = ""; dc.hidden = true; $("views").hidden = true; renderSignedOut(); });
  $("views").hidden = false;
  $("views").querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => show(b.dataset.view as View)));
  // A role named from the Application kit is waiting for its form: that is why the member clicked. Open there.
  if (await applyWaiting()) return show("apply");
  // Open on the scan if one is running — the member came back to see how it's going.
  const running = await send({ type: "scan-status" });
  show(running.ok && running.value && !running.value.finishedAt ? "boards" : "page");
}

/** Whether a role is waiting for its form on a page that could hold one; shows or hides the "Fill form" tab to match. */
async function applyWaiting(): Promise<boolean> {
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  const st = tab?.id ? await send({ type: "apply-state", tabId: tab.id }) : null;
  const waiting = !!st?.ok && !!st.value.pending;
  $("view-apply").hidden = !waiting;
  return waiting && !!tab?.url && /^https?:/.test(tab.url) && !tab.url.startsWith(state.session?.appOrigin ?? "\u0000");
}

function show(view: View) {
  $("views").querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", b.dataset.view === view));
  leaveScanView();
  if (view === "boards") void renderScanView(main);
  else if (view === "apply") void renderApplyView(main, () => { $("view-apply").hidden = true; show("page"); });
  else void captureCurrent();
}

function render(html: string) { main.innerHTML = html; }

function renderSignedOut() {
  render(`<div class="card"><h1>Connect to your account</h1>
    <p class="muted">${state.session?.connecting ? "A connect tab is open — finish there, then come back." : "Opens JobHackers in a tab. Sign in if you need to, say yes once, done."}</p>
    <div class="actions"><button id="connect" class="primary">${state.session?.connecting ? "Open the connect page again" : "Connect"}</button></div></div>`);
  $("connect").addEventListener("click", async () => { await send({ type: "connect" }); window.close(); });
}

async function captureCurrent() {
  render(`<p class="pulse">Reading this page…</p>`);
  const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return render(`<p class="muted">No page to read.</p>`);
  const r = await send({ type: "capture", tabId: tab.id });
  if (!r.ok) {
    if (r.code === "signed_out") { state.session = { ...state.session!, signedIn: false }; return renderSignedOut(); }
    render(`<div class="card"><p class="error">${esc(r.error)}</p>${r.code === "unsupported_page" ? `<p class="muted small">Open a careers page or a job posting, then click the icon — or scan your boards from the other tab.</p>` : `<div class="actions"><button id="retry" class="sm">Try again</button></div>`}</div>`);
    document.getElementById("retry")?.addEventListener("click", captureCurrent);
    return;
  }
  const c: Captured = r.value;
  state.me = c.me;
  if (state.me.email) $("who").textContent = state.me.email;
  renderResult(c.result);
}

function renderResult(r: CaptureResult) {
  if (r.kind === "posting") return renderPosting(r);
  if (r.kind === "listing") return renderListing(r);
  render(`<div class="card"><h1>${esc(r.title || "This page")}</h1><p class="muted">Nothing to keep here — ${esc(r.reason)}.</p>${r.listingUrl ? `<p class="muted small">This site's job list is behind <a href="${esc(r.listingUrl)}">${esc(r.listingLabel || "its search page")}</a> — open that and click again.</p>` : `<p class="muted small">Open a posting or a careers list and click again.</p>`}</div>`);
}

const itemFromPosting = (r: CapturePosting): InboxItem => ({ url: r.posting.finalUrl || r.url, title: r.posting.title || "Untitled posting", company: r.posting.company || companyFromHost(r.url), location: r.posting.location, postedAt: r.posting.postedAt, text: r.posting.text, liveness: r.posting.liveness });
const itemFromJob = (r: CaptureListing, j: CaptureJob): InboxItem => ({ url: j.url, title: j.title, company: r.board?.slug && !/\//.test(r.board.slug) ? r.board.slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : companyFromHost(r.url), location: j.location, postedAt: j.postedAt });

function renderPosting(r: CapturePosting) {
  const p = r.posting;
  const live = p.liveness.result;
  const facts = [p.company, p.location, p.postedAt ? `posted ${fmtDate(p.postedAt)}` : "", p.closesAt ? `closes ${fmtDate(p.closesAt)}` : ""].filter(Boolean).join(" · ");
  const sure = r.confidence === "high" ? "" : r.confidence === "medium" ? `<p class="muted small">Looks like a posting from its address; check the title before you keep it.</p>` : `<p class="muted small">This may not be a job posting — keep it only if it is.</p>`;
  const have = onTracker(p.finalUrl || r.url);
  const actions = have
    ? `<p class="muted small">Already on your tracker.</p><div class="actions"><a class="btn primary" href="${esc(rowHref(have))}" target="_blank" rel="noopener">Open the row</a></div>`
    : `<div class="actions"><button id="inbox" class="primary">Add to inbox</button><button id="evaluate">Evaluate</button></div><p id="status" class="muted small"></p>`;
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
    $("status").innerHTML = `In your Pipeline inbox. <a href="${esc(rowHref(ids.get(item.url)!))}" target="_blank" rel="noopener">Open the row</a>`;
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
  const me = state.me;
  const shown = r.jobs.slice(0, 60);
  const row = (j: CaptureJob, i: number) => {
    const have = onTracker(j.url);
    const meta = [j.location, j.postedAt ? `posted ${fmtDate(j.postedAt)}` : ""].filter(Boolean).join(" · ");
    const action = have ? `<a href="${esc(rowHref(have))}" target="_blank" rel="noopener" class="muted small">On tracker</a>` : `<button class="sm" data-i="${i}">Add to inbox</button>`;
    return `<div class="row${j.matches ? "" : " dim"}" data-row="${i}"><a href="${esc(j.url)}" target="_blank" rel="noopener"><span class="t">${esc(j.title)}</span>${archetypeTag(j)}${meta ? `<br><span class="m">${esc(meta)}</span>` : ""}</a>${action}</div>`;
  };
  const fresh = shown.filter((j) => j.matches && !onTracker(j.url));
  const here = companyKey(r.url);
  const tracked = !!here && !!me?.trackedCompanies.some((c) => companyKey(c.url) === here);
  const board = r.board ? `<p class="muted small">A ${esc(r.board.label)} board${tracked ? " — already in your Portals." : `. <button id="track" class="sm">Track this company</button> <span id="track-status"></span>`}</p>` : `<p class="muted small">${tracked ? "Already in your Portals." : `<button id="track" class="sm">Track this careers page</button> <span id="track-status"></span>`}</p>`;
  const archetypes = me?.archetypes ?? [];
  const kw = archetypes.length ? `<p class="muted small">${r.matched} match your archetypes (${esc(archetypes.map((a) => a.name).join(" · "))}).</p>`
    : me && (me.keywords.include.length || me.keywords.exclude.length) ? `<p class="muted small">${r.matched} match your titles${me.keywords.include.length ? ` (${esc(me.keywords.include.join(" · "))})` : ""}.</p>`
    : `<p class="muted small">No archetypes or title filter yet — every role shows as a match. Describe your roles under Targets › Target roles, or set Portals › Title filter.</p>`;
  render(`<div class="card">
    <h1>${esc(r.title || "Open roles")}</h1>
    <p class="muted">${r.total} role${r.total === 1 ? "" : "s"} on this page${r.next ? " · there's a next page" : ""}</p>
    ${kw}${board}
    ${fresh.length > 1 ? `<div class="actions"><button id="inbox-all" class="primary sm">Add all ${fresh.length} matching to inbox</button> <span id="all-status" class="muted small"></span></div>` : ""}
    ${shown.map(row).join("") || `<p class="muted small">No posting links read on this page yet.</p>`}
    ${r.jobs.length > shown.length ? `<p class="muted small">…and ${r.jobs.length - shown.length} more.</p>` : ""}
  </div>`);

  const markDone = (i: number, id: string) => { const el = main.querySelector<HTMLElement>(`[data-row="${i}"] button`); if (el) el.outerHTML = `<a href="${esc(rowHref(id))}" target="_blank" rel="noopener" class="muted small">In inbox</a>`; };
  main.querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => b.addEventListener("click", async () => {
    const i = Number(b.dataset.i); const j = shown[i]; b.disabled = true; b.textContent = "Adding…";
    const ids = await toInbox([itemFromJob(r, j)]);
    if (typeof ids === "string") { b.disabled = false; b.textContent = "Add to inbox"; b.title = ids; return; }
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
    $("track-status").innerHTML = !t.ok ? `<span class="error">${esc(t.error)}</span>` : t.value.added ? `Tracked as <em>${esc(t.value.line)}</em> — Explore will scan it.` : "Already in your Portals.";
    if (!t.ok) b.disabled = false; else b.remove();
  });
}

boot().catch((e) => render(`<p class="error">${esc(e instanceof Error ? e.message : String(e))}</p>`));
