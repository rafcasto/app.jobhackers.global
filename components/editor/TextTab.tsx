"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import JourneyMap, { JourneySelect } from "@/components/editor/JourneyMap";
import MenuEditor from "@/components/editor/MenuEditor";
import PageFields, { sectionOf } from "@/components/editor/PageFields";
import ReviewSheet, { type Waiting } from "@/components/editor/ReviewSheet";
import { fieldId, type FieldActions } from "@/components/editor/TextField";
import TextPreview from "@/components/editor/TextPreview";
import { EmptyState } from "@/components/pipeline/shared";
import Segmented from "@/components/shell/Segmented";
import { useShowPublished } from "@/components/text/TextProvider";
import type { Call } from "@/lib/access/useApi";
import { STOPS, keysAt, pathTo, stopsOf } from "@/lib/text/journey";
import { keysIn, sectionsAt } from "@/lib/text/layout";
import { ALL_TEXT, MAX_CHANGES, publishedOf, type TextAction, type TextEntries } from "@/lib/text/registry";
import { parseText, sayFrom } from "@/lib/text/types";

const PATH = "/api/editor/text";
type Show = "all" | "edited" | "drafts";
/** What was typed and not saved when the editor was last left for another page, and the version each text was on. */
let left: { typed: Readonly<Record<string, string>>; seen: Readonly<Record<string, number>> } = { typed: {}, seen: {} };
interface Saved { entries: TextEntries; conflicts: string[] }
const texts = (n: number) => `${n} text${n === 1 ? "" : "s"}`;
const without = <V,>(from: Readonly<Record<string, V>>, keys: readonly string[]) => Object.fromEntries(Object.entries(from).filter(([k]) => !keys.includes(k)));

// Pick a page on the map, reword as many of its texts as needed, see them in place, publish them together.
export default function TextTab({ call }: { call: Call }) {
  const showPublished = useShowPublished();
  const [entries, setEntries] = useState<TextEntries | null>(null);
  // What is typed is kept per text, so moving between pages loses nothing. Only texts that differ from what is saved.
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>(() => left.typed);
  /** Drafts saved on this visit: ticked when publishing. Others' drafts are listed but not ticked. */
  const [mine, setMine] = useState<ReadonlySet<string>>(new Set());
  const [clashes, setClashes] = useState<ReadonlySet<string>>(new Set());
  const [at, setAt] = useState(STOPS[0].id);
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [turned, setTurned] = useState<Readonly<Record<string, boolean>>>({});
  const [goTo, setGoTo] = useState<{ key: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    call<{ entries: TextEntries }>(PATH).then((r) => {
      if (!live) return;
      setEntries(r.entries);
      setClashes(new Set(Object.keys(left.typed).filter((k) => (r.entries[k]?.at ?? 0) !== left.seen[k])));
    }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the text."); });
    return () => { live = false; };
  }, [call]);
  useEffect(() => { if (entries) left = { typed, seen: Object.fromEntries(Object.keys(typed).map((k) => [k, entries[k]?.at ?? 0])) }; }, [typed, entries]);
  const unsaved = Object.keys(typed);
  useEffect(() => {
    if (!unsaved.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved.length]);
  // A search result, or a text that needs a decision: its page is drawn first, then the field takes the focus.
  useEffect(() => {
    if (!goTo) return;
    const field = document.getElementById(fieldId(goTo.key));
    field?.focus({ preventScroll: true }); field?.scrollIntoView({ block: "center" });
  }, [goTo]);

  const published = useMemo(() => publishedOf(entries ?? {}), [entries]);
  const words = useMemo(() => {
    // The preview shows the page as it would be: published, then drafts, then what is typed, where it passes the checks.
    const out: Record<string, string> = { ...published };
    for (const [k, v] of [...Object.entries(entries ?? {}).map(([k, e]) => [k, e.draft] as const), ...Object.entries(typed)]) {
      const parsed = v !== undefined && Object.hasOwn(ALL_TEXT, k) ? parseText(ALL_TEXT[k], v) : null;
      if (parsed && "text" in parsed) out[k] = parsed.text;
    }
    return out;
  }, [published, entries, typed]);

  const type = useCallback((key: string, value: string | undefined) => {
    setNotice(null);
    setTyped((t) => (value === undefined ? without(t, [key]) : { ...t, [key]: value }));
    if (value === undefined) setClashes((c) => new Set([...c].filter((k) => k !== key)));
  }, []);
  const save = useCallback(async (action: TextAction, changes: { key: string; text: string | null; seen: number }[], done: string): Promise<Saved | null> => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const saved = await call<Saved>(PATH, { method: "PUT", body: JSON.stringify({ action, changes }) }), keys = changes.map((c) => c.key);
      setEntries(saved.entries);
      if (saved.conflicts.length) { setClashes((c) => new Set([...c, ...saved.conflicts])); return saved; }
      setTyped((t) => without(t, keys));
      setMine((m) => new Set([...[...m].filter((k) => !keys.includes(k)), ...(action === "draft" ? changes.filter((c) => c.text !== null).map((c) => c.key) : [])]));
      setNotice(done);
      if (action === "publish") showPublished(publishedOf(saved.entries)); // this window's own menu
      return saved;
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); return null; } finally { setBusy(false); }
  }, [call, showPublished]);

  const actions = useMemo<FieldActions>(() => ({
    call, type, focus: setActive,
    dropDraft: (...keys) => void save("draft", keys.map((key) => ({ key, text: null, seen: entries?.[key]?.at ?? 0 })), keys.length > 1 ? `${texts(keys.length)}: drafts discarded.` : "Draft discarded."),
    settle: (key, keep) => { if (keep) setClashes((c) => new Set([...c].filter((k) => k !== key))); else type(key, undefined); },
  }), [call, type, save, entries]);

  if (!entries) return error ? <p role="alert" className="text-sm text-jh-red">{error}</p> : <p className="animate-pulse text-jh-mute">Loading…</p>;

  const liveOf = (key: string) => published[key] ?? ALL_TEXT[key].original;
  const valueOf = (key: string) => typed[key] ?? entries[key]?.draft ?? liveOf(key);
  const isPending = (k: string) => entries[k]?.draft !== undefined || typed[k] !== undefined;
  const problemOf = (k: string) => { const p = parseText(ALL_TEXT[k], valueOf(k)); return "problem" in p ? p.problem : clashes.has(k) ? "Someone else changed this. Choose a version first." : null; };
  const cleaned = (k: string) => { const p = parseText(ALL_TEXT[k], valueOf(k)); return "text" in p ? p.text : valueOf(k); };
  const change = (key: string) => ({ key, text: cleaned(key), seen: entries[key]?.at ?? 0 });

  const q = query.trim().toLowerCase(), say = sayFrom(published);
  // Searching or filtering looks on every page; picking a page on the map goes back to that one.
  const across = q !== "" || show !== "all";
  const matches = (k: string) => (show === "all" || (show === "edited" ? k in published : isPending(k)))
    && (!q || [ALL_TEXT[k].original, ALL_TEXT[k].where, liveOf(k), valueOf(k)].some((s) => s.toLowerCase().includes(q)));
  // A text on two pages is found once, under the first of them.
  const groups = across ? STOPS.map((s) => ({ key: s.id, path: pathTo(s.id, say), keys: keysAt(s.id).filter((k) => stopsOf(k)[0] === s && matches(k)) })).filter((g) => g.keys.length > 0) : [];
  const go = (id: string) => { setAt(id); setQuery(""); setShow("all"); setActive(null); setGoTo(null); setNotice(null); if ((list.current?.getBoundingClientRect().top ?? 0) < 0) list.current?.scrollIntoView(); };
  function openText(key: string) {
    setNotice(null);
    const stop = !across && keysAt(at).includes(key) ? at : stopsOf(key)[0].id;
    setAt(stop); setQuery(""); setShow("all"); setActive(key); setGoTo({ key });
    setTurned((t) => ({ ...t, [sectionOf(stop, key)]: true }));
  }
  const map = { at: across ? null : at, onGo: go, say, isPending };
  const shownKey = active && keysAt(at).includes(active) ? active : keysIn(sectionsAt(at)[0])[0];

  const waiting: Waiting[] = STOPS.flatMap((s) => keysAt(s.id).filter((k) => stopsOf(k)[0] === s && isPending(k)))
    .map((key) => ({ key, path: pathTo(stopsOf(key)[0].id, say), from: liveOf(key), to: cleaned(key), problem: problemOf(key), mine: typed[key] !== undefined || mine.has(key) })).filter((r) => r.to !== r.from);
  const toFix = unsaved.filter(problemOf), savable = unsaved.filter((k) => !problemOf(k)), pages = new Set(unsaved.map((k) => stopsOf(k)[0].id)).size, drafted = waiting.filter((r) => r.mine).length;
  const saveDrafts = () => {
    if (busy || !savable.length) return;
    const now = savable.slice(0, MAX_CHANGES), rest = unsaved.length - now.length;
    void save("draft", now.map(change), `${texts(now.length)} saved as drafts. Only editors see them.${rest ? ` ${rest} not saved.` : ""}`).then(settleFirst);
  };
  const publish = (keys: string[]) => void save("publish", keys.map(change), `${texts(keys.length)} published. Members see ${keys.length === 1 ? "it" : "them"} the next time they open or reload the app.`).then((r) => { if (r) setReviewing(false); settleFirst(r); });
  /** Nothing was saved because someone else changed a text: go to the first one. */
  function settleFirst(saved: Saved | null) {
    if (!saved?.conflicts.length) return;
    // A draft of ours that clashed is typed text again, so "Keep mine" has something to keep.
    setTyped((t) => ({ ...Object.fromEntries(saved.conflicts.map((k) => [k, valueOf(k)])), ...t }));
    setError(`Nothing was saved: someone else changed ${texts(saved.conflicts.length)}. Choose a version, then try again.`);
    openText(saved.conflicts[0]);
  }

  return (
    <div onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s" && !reviewing) { e.preventDefault(); saveDrafts(); } }}>
      <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="hidden xl:sticky xl:top-6 xl:block xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto"><JourneyMap {...map} /></div>
        <section ref={list} aria-label="Text" className={`min-w-0 scroll-mt-6 space-y-4 ${across || at === "menu" ? "lg:col-span-2" : ""}`}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jh-mute" strokeWidth={1.5} aria-hidden />
            <input type="search" aria-label="Find text" placeholder="Find the words you see on screen" className="field h-11 py-0 !pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="xl:hidden"><JourneySelect {...map} /></div>
          <Segmented<Show> size="sm" items={[{ key: "all", label: "All text" }, { key: "edited", label: "Changed" }, { key: "drafts", label: "Drafts" }]} value={show} onChange={setShow} label="Show" />
          {!across && at === "menu" && <MenuEditor active={active} onSelect={setActive} typed={typed} entries={entries} clashes={clashes} busy={busy} liveOf={liveOf} valueOf={valueOf} say={say} actions={actions} onOpen={openText} />}
          {!across && at !== "menu" && <PageFields key={at} stop={at} path={pathTo(at, say)} typed={typed} entries={entries} liveOf={liveOf} valueOf={valueOf} clashes={clashes} active={active} busy={busy} turned={turned} onTurn={(id, open) => setTurned((t) => ({ ...t, [id]: open }))} actions={actions} words={words} />}
          {across && groups.length === 0 && <div className="card p-6"><EmptyState title={q ? "No text matches" : show === "drafts" ? "No drafts" : "Nothing changed yet"} body={q ? "Try fewer words, or pick the page it is on." : show === "drafts" ? "Save a draft to finish a wording later. Members don’t see it." : "Every text still has its original wording."} /></div>}
          {groups.map((g) => (
            <div key={g.key} className="space-y-2">
              <h2 className="text-sm">{g.path}</h2>
              <ul className="rows">
                {g.keys.map((k) => (
                  <li key={k}>
                    <button type="button" onClick={() => openText(k)} className="flex min-h-[44px] w-full items-center gap-3 px-2 py-2 text-left transition-colors duration-200 ease-out hover:bg-jh-mist">
                      <span className="min-w-0 flex-1"><span className="block truncate text-ui text-jh-ink">{valueOf(k)}</span><span className="block truncate text-xs text-jh-mute">{ALL_TEXT[k].where}</span></span>
                      {k in published && <span className="pill-visible shrink-0">changed</span>}
                      {isPending(k) && <span className="pill-neutral shrink-0">{typed[k] !== undefined ? "not saved" : "draft"}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        {!across && at !== "menu" && (
          <aside aria-label="Preview" className="hidden min-w-0 space-y-2 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
            <p className="text-sm text-jh-mute">Preview: {ALL_TEXT[shownKey].where}</p>
            <TextPreview textKey={shownKey} text={words} stop={at} onPick={openText} />
          </aside>
        )}
      </div>

      {(unsaved.length > 0 || drafted > 0 || notice || error) && (
        <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom,0px))] z-20 mt-6 flex flex-wrap items-center gap-3 rounded-md border border-jh-line bg-white p-4 shadow-jh-3 md:bottom-4">
          <div className="min-w-0 flex-1 basis-48">
            {unsaved.length > 0 ? <p className="text-sm text-jh-ink"><strong>{unsaved.length} change{unsaved.length === 1 ? "" : "s"} on {pages} page{pages === 1 ? "" : "s"}</strong> <span className={toFix.length ? "text-jh-red" : "text-jh-mute"}>{toFix.length ? `${toFix.length} to fix` : "Not saved yet"}</span></p>
              : drafted > 0 && !notice && <p className="text-sm text-jh-ink"><strong>{texts(drafted)} in draft</strong> <span className="text-jh-mute">Only editors see them</span></p>}
            {notice && <p role="status" className="text-sm text-rb-green-dark">{notice}</p>}
            {error && !reviewing && <p role="alert" className="text-sm text-jh-red">{error}</p>}
          </div>
          {discarding && unsaved.length > 0 ? (
            <>
              <button type="button" className="quiet" onClick={() => setDiscarding(false)}>Keep editing</button>
              <button type="button" className="btn-secondary" onClick={() => { setTyped({}); setClashes(new Set()); setDiscarding(false); setError(null); }}>Discard {texts(unsaved.length)}</button>
            </>
          ) : (
            <>
              {toFix.length > 0 && <button type="button" className="quiet" onClick={() => openText(toFix[0])}>Show me</button>}
              {unsaved.length > 0 && <button type="button" className="quiet" disabled={busy} onClick={() => setDiscarding(true)}>Discard</button>}
              {unsaved.length > 0 && <button type="button" className="btn-secondary" disabled={busy || !savable.length} onClick={saveDrafts}>Save drafts</button>}
              {(unsaved.length > 0 || drafted > 0) && <button type="button" className="btn-primary" disabled={busy} onClick={() => { setError(null); setReviewing(true); }}>Review and publish</button>}
            </>
          )}
        </div>
      )}
      {reviewing && <ReviewSheet rows={waiting} busy={busy} error={error} onPublish={publish} onClose={() => setReviewing(false)} />}
    </div>
  );
}
