// What both popup views share: the message channel, the member's state, small render helpers, and the inbox call.

import { ext } from "../shared/browser";
import type { Request, ReplyFor, SessionState } from "../shared/messages";
import type { CaptureJob, InboxItem, MeResponse } from "../../../lib/extension/contract";
import { urlKey } from "../../../lib/extension/inbox";

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const send = <R extends Request>(req: R) => ext.runtime.sendMessage(req) as Promise<ReplyFor<R>>;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
export const fmtDate = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
export const fmtTime = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
/** The member's calendar day, not UTC's — the row's `stateAt` should match what Today shows them. */
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
/** The archetype a role matched, as a small tag beside its title — an adjacent one a shade fainter. Nothing when none matched. */
export const archetypeTag = (j: Pick<CaptureJob, "archetype" | "fit">) => (j.archetype ? ` <span class="tag${j.fit === "adjacent" ? " adj" : ""}" title="${esc(j.fit ?? "")}">${esc(j.archetype)}</span>` : "");

export const state: { session: SessionState | null; me: MeResponse | null } = { session: null, me: null };
export const onTracker = (url: string) => state.me?.tracker.find((t) => t.key === urlKey(url))?.id ?? null;
export const rowPath = (id: string) => `/pipeline/tracker?open=${encodeURIComponent(id)}`;
export const rowHref = (id: string) => `${state.session?.appOrigin ?? ""}${rowPath(id)}`;

/** Puts items in the inbox; returns the ids by URL (added or already there), or an error message. */
export async function toInbox(items: InboxItem[]): Promise<Map<string, string> | string> {
  const r = await send({ type: "inbox", items, today: today() });
  if (!r.ok) return r.error;
  const ids = new Map<string, string>();
  for (const x of [...r.value.added, ...r.value.existing]) ids.set(x.url, x.id);
  if (state.me) state.me = { ...state.me, tracker: [...state.me.tracker, ...[...ids].map(([url, id]) => ({ key: urlKey(url), id }))] };
  return ids;
}

/** Loads the member once per popup life; later calls reuse it. */
export async function loadMe(): Promise<MeResponse | string> {
  if (state.me) return state.me;
  const r = await send({ type: "capture-me" });
  if (!r.ok) return r.error;
  state.me = r.value;
  return r.value;
}
