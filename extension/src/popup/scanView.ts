// "My portals": the member's tracked careers pages, read in hidden tabs by the background — career-ops' scan, in the
// browser. Permissions are asked here, in the click, one prompt for every site; the scan itself runs in the
// background and this view polls its progress, then lists what's new with Inbox buttons.

import { ext } from "../shared/browser";
import { freshJobs, originOf } from "../background/scan";
import { boardsFromMe } from "../background/schedule";
import type { ScanBoard, ScanProgress, ScanBoardResult, InboxItem } from "../../../lib/extension/contract";
import { companyFromHost } from "../../../lib/extension/inbox";
import { $, archetypeTag, esc, fmtDate, fmtTime, hostOf, loadMe, onTracker, rowHref, send, state, toInbox } from "./shared";

let poll: ReturnType<typeof setInterval> | undefined;
export function leaveScanView() { if (poll) clearInterval(poll); poll = undefined; }

const boardsOf = (): ScanBoard[] => boardsFromMe(state.me!);

async function missingOrigins(boards: ScanBoard[]): Promise<string[]> {
  const origins = [...new Set(boards.map((b) => originOf(b.url)!))];
  const out: string[] = [];
  for (const o of origins) if (!(await ext.permissions.contains({ origins: [`${o}/*`] }))) out.push(o);
  return out;
}

export async function renderScanView(main: HTMLElement) {
  leaveScanView();
  main.innerHTML = `<p class="pulse">Loading your portals…</p>`;
  const me = await loadMe();
  if (typeof me === "string") { main.innerHTML = `<div class="card"><p class="error">${esc(me)}</p></div>`; return; }
  const boards = boardsOf();
  const running = await send({ type: "scan-status" });
  const last = running.ok ? running.value : null;
  if (last && !last.finishedAt) return watch(main, boards);
  renderStart(main, boards, last);
}

async function renderStart(main: HTMLElement, boards: ScanBoard[], last: ScanProgress | null) {
  const appOrigin = state.session?.appOrigin ?? "";
  if (boards.length === 0) {
    main.innerHTML = `<div class="card"><h1>No portals yet</h1><p class="muted">Add companies with their careers URLs under <a href="${appOrigin}/profile/target-companies?section=tracked" target="_blank" rel="noopener">Portals › Tracked companies</a>. Then scan them from here.</p></div>`;
    return;
  }
  const missing = await missingOrigins(boards);
  const kw = state.me!.keywords, archetypes = state.me!.archetypes ?? [];
  const against = archetypes.length
    ? `Matched against your archetypes: ${esc(archetypes.map((a) => a.name).join(" · "))}${kw.include.length ? ` — plus the keywords ${esc(kw.include.join(" · "))}` : ""}.`
    : kw.include.length ? `Titles must carry: ${esc(kw.include.join(" · "))}.` : `No archetypes or title filter set — every role counts as a match.`;
  main.innerHTML = `<div class="card">
    <h1>Scan ${boards.length} board${boards.length === 1 ? "" : "s"} in this browser</h1>
    <p class="muted">Each careers page opens in a hidden tab, as you'd see it — script-drawn lists and signed-in sites included — then closes.</p>
    <p class="muted small">${against}</p>
    ${missing.length ? `<p class="muted small">First, let the extension read ${missing.length} site${missing.length === 1 ? "" : "s"}: <span class="mono">${missing.map((o) => esc(hostOf(o))).join(", ")}</span>. One prompt, once.</p>
      <div class="actions"><button id="allow" class="primary">Allow ${missing.length} site${missing.length === 1 ? "" : "s"}</button></div>` : `<div class="actions"><button id="start" class="primary">Scan now</button></div>`}
    <p id="scan-note" class="muted small"></p>
  </div>
  <div class="card sched">
    <label class="check"><input type="checkbox" id="sched-on"> Scan every day at <select id="sched-hour" aria-label="Hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}">${String(h).padStart(2, "0")}:00</option>`).join("")}</select> while this browser is open</label>
    <p id="sched-note" class="muted small">A count on the icon says what's new; it clears when you look.</p>
  </div>
  ${last?.finishedAt ? renderLast(last) : ""}`;
  void (async () => {
    const r = await send({ type: "schedule-get" });
    if (!r.ok) return;
    const on = $<HTMLInputElement>("sched-on"), hour = $<HTMLSelectElement>("sched-hour");
    const show = (st: typeof r.value) => { on.checked = st.settings.enabled; hour.value = String(st.settings.hour); hour.disabled = !st.settings.enabled; $("sched-note").textContent = st.nextRunAt ? `Next: ${fmtTime(st.nextRunAt)}. A count on the icon says what's new; it clears when you look.` : "A count on the icon says what's new; it clears when you look."; };
    show(r.value);
    const save = async () => { const u = await send({ type: "schedule-set", settings: { enabled: on.checked, hour: Number(hour.value) } }); if (u.ok) show(u.value); };
    on.addEventListener("change", save); hour.addEventListener("change", save);
  })();
  $("allow")?.addEventListener("click", async () => {
    // Called inside the click, as the browser requires; one prompt for every site.
    const ok = await ext.permissions.request({ origins: missing.map((o) => `${o}/*`) }).catch(() => false);
    if (!ok) { $("scan-note").textContent = "No access given — those boards will be skipped until you allow them."; }
    renderStart(main, boards, last);
  });
  $("start")?.addEventListener("click", async () => {
    const r = await send({ type: "scan", request: { boards, include: kw.include, exclude: kw.exclude, archetypes }, gesture: false });
    if (!r.ok) { $("scan-note").innerHTML = `<span class="error">${esc(r.error)}</span>`; return; }
    watch(main, boards);
  });
  wireFresh(main, last);
}

function watch(main: HTMLElement, boards: ScanBoard[]) {
  leaveScanView();
  const tick = async () => {
    const r = await send({ type: "scan-status" });
    if (!r.ok || !r.value) return;
    const p = r.value;
    renderProgress(main, p);
    if (p.finishedAt) { leaveScanView(); renderStart(main, boards, p); }
  };
  void tick();
  poll = setInterval(tick, 700);
}

const STATUS_LABEL: Record<ScanBoardResult["status"], string> = { queued: "queued", permission: "needs your OK", opening: "opening…", reading: "reading…", paging: "next page…", ok: "read", error: "failed", cancelled: "cancelled" };

function renderProgress(main: HTMLElement, p: ScanProgress) {
  const done = p.boards.filter((b) => ["ok", "error", "permission", "cancelled"].includes(b.status)).length;
  main.innerHTML = `<div class="card">
    <h1>Scanning… ${done} of ${p.boards.length}</h1>
    <div class="bar"><span style="width:${Math.round((done / Math.max(1, p.boards.length)) * 100)}%"></span></div>
    ${p.boards.map((b) => `<div class="row"><span class="t">${esc(b.name || hostOf(b.url))}</span><span class="m ${b.status}">${STATUS_LABEL[b.status]}${b.status === "ok" ? ` · ${b.total} role${b.total === 1 ? "" : "s"}, ${b.matched} match` : ""}</span></div>`).join("")}
    <div class="actions"><button id="cancel" class="sm">Stop</button></div>
  </div>`;
  $("cancel")?.addEventListener("click", () => send({ type: "scan-cancel" }));
}

function renderLast(p: ScanProgress): string {
  const fresh = freshJobs(p, new Set(state.me!.tracker.map((t) => t.key)));
  const problems = p.boards.filter((b) => b.status !== "ok");
  const rows = fresh.slice(0, 80).map(({ board, job }, i) => `<div class="row" data-row="${i}"><a href="${esc(job.url)}" target="_blank" rel="noopener"><span class="t">${esc(job.title)}</span>${archetypeTag(job)}<br><span class="m">${esc([board.name || hostOf(board.url), job.location, job.postedAt ? `posted ${fmtDate(job.postedAt)}` : ""].filter(Boolean).join(" · "))}</span></a><button class="sm" data-i="${i}">Add to inbox</button></div>`).join("");
  return `<div class="card">
    <h1>${fresh.length ? `${fresh.length} new role${fresh.length === 1 ? "" : "s"}` : "Nothing new"}</h1>
    <p class="muted small">Scanned ${esc(fmtTime(p.finishedAt!))} · ${p.boards.filter((b) => b.status === "ok").length} of ${p.boards.length} boards read · ${p.boards.reduce((n, b) => n + b.total, 0)} roles seen, ${p.boards.reduce((n, b) => n + b.matched, 0)} match your titles.</p>
    ${fresh.length > 1 ? `<div class="actions"><button id="inbox-all" class="primary sm">Add all ${fresh.length} to inbox</button> <span id="all-status" class="muted small"></span></div>` : ""}
    ${rows}
    ${fresh.length > 80 ? `<p class="muted small">…and ${fresh.length - 80} more.</p>` : ""}
  </div>
  ${problems.length ? `<div class="card"><h1>Portals</h1>${p.boards.map((b) => `<div class="row"><span><span class="t">${esc(b.name || hostOf(b.url))}</span><br><span class="m ${b.status}">${STATUS_LABEL[b.status]}${b.note ? ` · ${esc(b.note)}` : ""}${b.error ? ` · ${esc(b.error)}` : ""}</span></span></div>`).join("")}</div>` : ""}`;
}

function wireFresh(main: HTMLElement, p: ScanProgress | null) {
  if (!p?.finishedAt) return;
  const fresh = freshJobs(p, new Set(state.me!.tracker.map((t) => t.key))).slice(0, 80);
  const item = ({ board, job }: (typeof fresh)[number]): InboxItem => ({ url: job.url, title: job.title, company: board.name || companyFromHost(board.url), location: job.location, postedAt: job.postedAt });
  const markDone = (i: number, id: string) => { const el = main.querySelector<HTMLElement>(`[data-row="${i}"] button`); if (el) el.outerHTML = `<a href="${esc(rowHref(id))}" target="_blank" rel="noopener" class="muted small">In inbox</a>`; };
  main.querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((b) => b.addEventListener("click", async () => {
    const i = Number(b.dataset.i); b.disabled = true; b.textContent = "Adding…";
    const ids = await toInbox([item(fresh[i])]);
    if (typeof ids === "string") { b.disabled = false; b.textContent = "Add to inbox"; b.title = ids; return; }
    markDone(i, ids.get(fresh[i].job.url) ?? onTracker(fresh[i].job.url) ?? "");
  }));
  $("inbox-all")?.addEventListener("click", async (e) => {
    const b = e.currentTarget as HTMLButtonElement; b.disabled = true; $("all-status").textContent = "Adding…";
    const ids = await toInbox(fresh.map(item));
    if (typeof ids === "string") { b.disabled = false; $("all-status").innerHTML = `<span class="error">${esc(ids)}</span>`; return; }
    fresh.forEach((f, i) => { const id = ids.get(f.job.url); if (id) markDone(i, id); });
    $("all-status").textContent = `${ids.size} in your inbox.`;
  });
}
