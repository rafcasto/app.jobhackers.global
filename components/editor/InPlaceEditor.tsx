"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil } from "lucide-react";
import ReviewSheet from "@/components/editor/ReviewSheet";
import TextField, { fieldId, type FieldActions } from "@/components/editor/TextField";
import { usePublishedSay, useSetEditSay, useShowPublished } from "@/components/text/TextProvider";
import { useApi } from "@/lib/access/useApi";
import { draftsOf, fitting, keyAt, markedSay, twinsOf, waitingOf } from "@/lib/text/inPlace";
import { pathTo, stopsOf } from "@/lib/text/journey";
import { kindOf } from "@/lib/text/layout";
import { bare, hasMark, marksIn } from "@/lib/text/marks";
import { isPhone } from "@/lib/text/menuPlaces";
import { ALL_TEXT, publishedOf, type TextAction, type TextEntries } from "@/lib/text/registry";
import { parseText } from "@/lib/text/types";

const PATH = "/api/editor/text";
interface Rect { left: number; top: number; right: number; bottom: number }
/** A text in view: `x` and `y` are the middle of its pencil. */
interface Spot { id: string; key: string; words: string; x: number; y: number; rect: Rect }
/** The text being changed. `value` is undefined until something is typed. `twins`: menu names that can change with it. */
interface Box { key: string; value?: string; twins: readonly string[]; follow: boolean; rect: Rect }
/** Typing not saved when the app went to a page without pencils (the Editor). */
let left: Box | null = null;
const texts = (n: number) => `${n} text${n === 1 ? "" : "s"}`;

/** The part of `r` that its scrolling or cut-off parents let through; null when one of them is see-through (it shows on hover). */
function clip(r: Rect, el: Element): Rect | null {
  let { left, top, right, bottom } = r;
  for (let up: Element | null = el; up && up !== document.body; up = up.parentElement) {
    const style = getComputedStyle(up);
    if (style.opacity === "0") return null;
    if (style.overflow === "visible") continue;
    const c = up.getBoundingClientRect();
    left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
  }
  return { left, top, right, bottom };
}

/** Every editable text a person can see right now. Not one behind a sheet, scrolled away or cut off. */
function look(): Spot[] {
  const spots: Spot[] = [], count = new Map<string, number>(), had = new Map<Element, Set<string>>();
  const add = (n: number, words: string, el: Element, box: Rect, corner: boolean) => {
    const key = keyAt(n);
    if (!key || box.bottom < 0 || box.top > window.innerHeight) return;
    // The same words on every row or card are one text: one pencil in each part of the screen.
    const part = el.closest("nav, aside, main, [role=dialog]") ?? document.body, got = had.get(part) ?? new Set<string>();
    if (got.has(key)) return;
    const rect = clip(box, el);
    if (!rect || rect.right - rect.left < 4 || rect.bottom - rect.top < 4) return;
    const top = document.elementsFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2).find((e) => !e.closest("[data-pencil]"));
    if (!top || !(el.contains(top) || top.contains(el))) return;
    had.set(part, got.add(key));
    const nth = count.get(key) ?? 0;
    count.set(key, nth + 1);
    spots.push({ id: `${key}:${nth}`, key, words, rect, x: rect.right + (corner ? 6 : 13), y: corner ? rect.top - 5 : (rect.top + rect.bottom) / 2 });
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode as Text, el = node.parentElement;
    if (!el || !hasMark(node.data) || el.closest("script, style, option")) continue;
    for (const m of marksIn(node.data)) {
      const range = document.createRange();
      range.setStart(node, m.start); range.setEnd(node, m.end);
      const last = [...range.getClientRects()].findLast((r) => r.width > 0);
      // Beside the words, or on their corner where a button's edge or more words follow.
      if (last) add(m.n, bare(node.data.slice(m.start, m.end)), el, last, !!el.closest("button, .btn-primary, .btn-secondary") || !!node.nextSibling || bare(node.data.slice(m.end)) !== "");
    }
  }
  for (const el of document.body.querySelectorAll("[title], [placeholder], a[aria-label], button[aria-label]")) for (const name of ["title", "placeholder", "aria-label"]) {
    if (name === "placeholder" && (el as HTMLInputElement).value) continue; // not showing
    const value = el.getAttribute(name);
    if (value && hasMark(value)) for (const m of marksIn(value)) add(m.n, bare(value.slice(m.start, m.end)), el, el.getBoundingClientRect(), true);
  }
  // A closed list shows one choice: the pencil is for that one.
  for (const el of document.body.querySelectorAll("select")) {
    const value = el.selectedOptions[0]?.text ?? "";
    for (const m of marksIn(value)) add(m.n, bare(value.slice(m.start, m.end)), el, el.getBoundingClientRect(), true);
  }
  // Never over the next words: up to the corner instead.
  for (const s of spots) {
    const covers = spots.some(({ rect: o }) => o !== s.rect && s.x + 10 > o.left && s.x - 10 < o.right && s.y + 8 > o.top && s.y - 8 < o.bottom);
    if (covers) { s.x = s.rect.right + 6; s.y = s.rect.top - 5; }
    s.x = Math.min(s.x, window.innerWidth - 12); s.y = Math.max(s.y, 12);
  }
  return spots;
}

/** Pencils on the app itself: click one, change the words where they stand, save a draft, publish the drafts together.
 *  The app keeps working around them. It saves through the same route as the Editor page. */
export default function InPlaceEditor({ onDone }: { onDone: () => void }) {
  const call = useApi(), say = usePublishedSay(), setEditSay = useSetEditSay(), showPublished = useShowPublished();
  const [entries, setEntries] = useState<TextEntries | null>(null);
  const [box, setBox] = useState<Box | null>(() => left);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [over, setOver] = useState<string | null>(null);
  const [clash, setClash] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [mine, setMine] = useState<ReadonlySet<string>>(new Set());
  const [reviewing, setReviewing] = useState(0); // counts the times it opened: a new one starts with fresh ticks
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const layer = useRef<HTMLDivElement>(null), lookAgain = useRef(() => {}), opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    call<{ entries: TextEntries }>(PATH).then((r) => { if (live) { setEntries(r.entries); setError(null); } }, (e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the text."); });
    return () => { live = false; };
  }, [call, tries]);

  const dirty = box?.value !== undefined;
  useEffect(() => { left = dirty ? box : null; }, [box, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // The app shows the drafts, and what is being typed while it passes the checks.
  const words = useMemo(() => {
    const out = draftsOf(entries ?? {}), p = box?.value !== undefined ? parseText(ALL_TEXT[box.key], box.value) : null;
    if (box && p && "text" in p) for (const k of [box.key, ...(box.follow ? fitting(box.twins, p.text) : [])]) out[k] = p.text;
    return out;
  }, [entries, box]);
  useLayoutEffect(() => { if (entries) setEditSay(markedSay(words)); }, [entries, words, setEditSay]);
  useEffect(() => () => setEditSay(null), [setEditSay]);

  // The pencils follow the screen: whatever moves or redraws it, look again before the next frame.
  useEffect(() => {
    let frame = 0;
    const again = () => { frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (!layer.current) return;
      const next = look();
      setSpots((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    }); };
    const seen = new MutationObserver((all) => { if (all.some((m) => !layer.current?.contains(m.target))) again(); }), sized = new ResizeObserver(again);
    seen.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    sized.observe(document.body);
    window.addEventListener("scroll", again, true); window.addEventListener("resize", again); document.addEventListener("transitionend", again);
    lookAgain.current = again;
    again();
    return () => { cancelAnimationFrame(frame); seen.disconnect(); sized.disconnect(); window.removeEventListener("scroll", again, true); window.removeEventListener("resize", again); document.removeEventListener("transitionend", again); };
  }, []);

  // An open menu closes at a press outside it, and a sheet keeps Tab and Escape to itself: neither hears about ours. Copied
  // words leave their marks behind.
  useEffect(() => {
    const own = layer.current, stop = (e: Event) => e.stopPropagation();
    const press = (e: Event) => { e.stopPropagation(); if ((e.target as Element).closest("[data-pencil]")) e.preventDefault(); };
    const copy = (e: ClipboardEvent) => {
      const words = document.getSelection()?.toString() ?? "";
      if (!hasMark(words) || !e.clipboardData) return;
      e.clipboardData.setData("text/plain", bare(words)); e.preventDefault();
    };
    own?.addEventListener("pointerdown", stop); own?.addEventListener("mousedown", press); document.addEventListener("copy", copy);
    return () => { own?.removeEventListener("pointerdown", stop); own?.removeEventListener("mousedown", press); document.removeEventListener("copy", copy); };
  }, []);

  const open = box?.key;
  const ready = !!entries;
  useEffect(() => {
    if (!open || !ready) return;
    const field = document.getElementById(fieldId(open));
    field?.focus({ preventScroll: true });
    if (field instanceof HTMLTextAreaElement) field.select();
  }, [open, ready]);
  // The box, the bar and the review cover texts too.
  useEffect(() => lookAgain.current(), [box, entries, notice, error, reviewing]);

  const published = useMemo(() => publishedOf(entries ?? {}), [entries]);
  const liveOf = (k: string) => published[k] ?? ALL_TEXT[k].original, savedOf = (k: string) => entries?.[k]?.draft ?? liveOf(k);
  const close = () => { setBox(null); setClash(false); setNudge(false); setError(null); opener.current?.focus({ preventScroll: true }); };
  /** Typing is never dropped by a click elsewhere: save or cancel it first. */
  const settled = () => { if (!dirty) return true; setNudge(true); if (box) document.getElementById(fieldId(box.key))?.focus(); return false; };
  function edit(s: Spot, from: HTMLElement) {
    if (box?.key === s.key || !settled()) return;
    opener.current = from; setNotice(null); setError(null); setClash(false);
    setBox({ key: s.key, twins: twinsOf(s.key, savedOf), follow: true, rect: s.rect });
  }

  async function send(action: TextAction, changes: { key: string; text: string | null }[], done: string): Promise<string[] | null> {
    setBusy(true); setError(null); setNotice(null);
    try {
      const saved = await call<{ entries: TextEntries; conflicts: string[] }>(PATH, { method: "PUT", body: JSON.stringify({ action, changes: changes.map((c) => ({ ...c, seen: entries?.[c.key]?.at ?? 0 })) }) });
      setEntries(saved.entries);
      if (saved.conflicts.length) return saved.conflicts;
      setMine((m) => { const next = new Set(m); for (const c of changes) if (action === "draft" && c.text !== null) next.add(c.key); else next.delete(c.key); return next; });
      setNotice(done);
      if (action === "publish") showPublished(publishedOf(saved.entries));
      return [];
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); return null; } finally { setBusy(false); }
  }
  async function draft(b: Box, text: string | null) {
    const twins = !b.follow ? [] : text === null ? b.twins.filter((k) => entries?.[k]?.draft !== undefined) : fitting(b.twins, text);
    const clashes = await send("draft", [b.key, ...twins].map((key) => ({ key, text })), text === null ? "Draft discarded." : "Saved as a draft. Only editors see it.");
    if (clashes?.length === 0) return close();
    if (!clashes) return;
    setClash(clashes.includes(b.key));
    if (!clashes.includes(b.key)) setError("Nothing was saved: someone else just changed one of the other places. Save again to rename it too.");
  }
  async function publish(keys: string[]) {
    const clashes = await send("publish", keys.map((key) => ({ key, text: words[key] })), `${texts(keys.length)} published. Members see ${keys.length === 1 ? "it" : "them"} the next time they open or reload the app.`);
    if (clashes?.length === 0) return setReviewing(0);
    if (!clashes) return;
    setMine((m) => new Set([...m].filter((k) => !clashes.includes(k))));
    setReviewing((n) => n + 1);
    setError(`Nothing was published: someone else just changed ${texts(clashes.length)}. The list shows the latest wording. Check it, then publish again.`);
  }

  const type = useCallback((_key: string, value: string | undefined) => { setNudge(false); setBox((b) => b && { ...b, value }); }, []);
  const actions: FieldActions = {
    call, type, focus: () => {}, dropDraft: () => { if (box) void draft(box, null); },
    settle: (_key, keep) => { setClash(false); if (!keep) type("", undefined); },
  };
  const waiting = entries ? waitingOf(entries, liveOf, mine, say) : [];
  const parsed = box?.value !== undefined ? parseText(ALL_TEXT[box.key], box.value) : null, name = parsed && "text" in parsed ? parsed.text : null;
  const marked = spots.find((s) => s.id === over) ?? (box && spots.find((s) => s.key === box.key));

  return createPortal(
    <div ref={layer}>
      {entries && marked && <div aria-hidden data-pencil className="pointer-events-none fixed z-[84] rounded-xs ring-2 ring-jh-red/60" style={{ left: marked.rect.left - 3, top: marked.rect.top - 2, width: marked.rect.right - marked.rect.left + 6, height: marked.rect.bottom - marked.rect.top + 4 }} />}
      {entries && spots.map((s) => {
        const pending = entries[s.key]?.draft !== undefined || (box?.key === s.key && dirty);
        return (
          <button key={s.id} type="button" data-pencil aria-label={`Edit “${s.words}”${pending ? ", not published" : ""}`} title={`Edit “${s.words}”`} style={{ left: s.x, top: s.y }}
            onClick={(e) => edit(s, e.currentTarget)} onPointerEnter={() => setOver(s.id)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(s.id)} onBlur={() => setOver(null)}
            className="group fixed z-[85] grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-pill [@media(pointer:coarse)]:h-9 [@media(pointer:coarse)]:w-9">
            <span className={`grid h-5 w-5 place-items-center rounded-pill border shadow-jh-1 transition-colors duration-200 ease-out group-hover:border-jh-ink group-hover:bg-jh-ink group-hover:text-white ${pending ? "border-jh-warn-dot bg-mkt-hid-soft text-jh-warn" : "border-jh-line-2 bg-white text-jh-body"}`}><Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden /></span>
          </button>
        );
      })}

      {box && entries && (
        <form role="dialog" aria-label="Edit this text" style={placeOf(box.rect)} onSubmit={(e) => { e.preventDefault(); if (name && !clash && !busy) void draft(box, name); }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") { e.preventDefault(); if (settled()) close(); }
            // One line of text, so Enter saves it.
            if (e.key === "Enter" && !e.nativeEvent.isComposing && e.target instanceof HTMLTextAreaElement) { e.preventDefault(); e.currentTarget.requestSubmit(); }
          }}
          className="fixed z-[86] max-h-[70dvh] space-y-3 overflow-y-auto rounded-md border border-jh-line bg-white p-4 shadow-jh-3">
          <TextField k={box.key} typed={box.value} entry={entries[box.key]} live={liveOf(box.key)} clash={clash} active busy={busy} actions={actions} />
          {box.twins.length > 0 && (
            <label className="flex cursor-pointer items-start gap-2 text-sm text-jh-body">
              <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-jh-ink" checked={box.follow} onChange={(e) => setBox({ ...box, follow: e.target.checked })} />
              <span>Also change it here: {box.twins.map((k) => `${isPhone(k) ? "phone bottom bar" : `${pathTo(stopsOf(k)[0].id, say)}, ${kindOf(k).toLowerCase()}`}${name && !fitting([k], name).length ? " (too long, stays as it is)" : ""}`).join(", ")}</span>
            </label>
          )}
          {stopsOf(box.key).length > 1 && <p className="text-xs text-jh-mute">Also shows on: {stopsOf(box.key).slice(1).map((s) => pathTo(s.id, say)).join(", ")}</p>}
          {nudge && dirty && <p role="alert" className="text-sm text-jh-warn">Save or cancel this change first.</p>}
          {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
          <div className="flex items-center justify-end gap-4">
            <button type="button" className="quiet" onClick={close}>Cancel</button>
            <button type="submit" className="btn-secondary btn-sm" disabled={!name || clash || busy}>{busy ? "Saving…" : "Save draft"}</button>
          </div>
        </form>
      )}

      <section aria-label="Editing text" className="fixed inset-x-3 bottom-[calc(70px+env(safe-area-inset-bottom,0px))] z-[43] flex flex-wrap items-center gap-3 rounded-md border border-jh-line bg-white p-3 shadow-jh-3 md:bottom-4 md:left-[264px] md:right-6">
        <div className="min-w-0 flex-1 basis-40 text-sm">
          {error && !box && !reviewing ? <p role="alert" className="text-jh-red">{error}</p>
            : !entries ? <p className="animate-pulse text-jh-mute">Loading…</p>
            : notice ? <p role="status" className="text-rb-green-dark">{notice}</p>
            : <p className="text-jh-ink"><strong>Editing text.</strong> <span className="text-jh-mute">{waiting.length ? `${texts(waiting.length)} in draft. Only editors see them.` : "Click a pencil to change the words."}</span></p>}
        </div>
        {!entries && error && <button type="button" className="btn-secondary btn-sm" onClick={() => { setError(null); setTries(tries + 1); }}>Try again</button>}
        <button type="button" className={waiting.length ? "quiet" : "btn-secondary btn-sm"} onClick={() => { if (settled()) onDone(); }}>Done</button>
        {waiting.length > 0 && <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => { if (settled()) { setBox(null); setError(null); setReviewing(1); } }}>Review and publish</button>}
      </section>
      {reviewing > 0 && <ReviewSheet key={reviewing} rows={waiting} busy={busy} error={error} onPublish={(keys) => void publish(keys)} onClose={() => { setReviewing(0); setError(null); }} />}
    </div>,
    document.body,
  );
}

/** Under the words, or above them near the foot of the window. On a phone, at the top: the keyboard takes the rest. */
function placeOf(r: Rect): React.CSSProperties {
  const w = window.innerWidth, h = window.innerHeight, width = 360;
  if (w < 768) return { left: 8, right: 8, top: 8 };
  const left = Math.max(12, Math.min(r.left - 8, w - width - 12));
  return r.bottom + 340 > h && r.top > h / 2 ? { left, width, bottom: h - r.top + 12 } : { left, width, top: r.bottom + 12 };
}
