"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import History from "@/components/editor/History";
import JourneyMap, { JourneySelect } from "@/components/editor/JourneyMap";
import TextPreview from "@/components/editor/TextPreview";
import { EmptyState } from "@/components/pipeline/shared";
import Segmented from "@/components/shell/Segmented";
import { useShowPublished } from "@/components/text/TextProvider";
import type { Call } from "@/lib/access/useApi";
import { STOPS, keysAt, pathTo, stopsOf } from "@/lib/text/journey";
import { ALL_TEXT, publishedOf, type TextAction, type TextEntries } from "@/lib/text/registry";
import { parseText, sayFrom, tokensOf } from "@/lib/text/types";

const PATH = "/api/editor/text";
type Show = "all" | "edited" | "drafts";

// Find a text by the page members read it on, or by its words; reword it beside the original, see it in place, publish.
export default function TextTab({ call }: { call: Call }) {
  const showPublished = useShowPublished();
  const [entries, setEntries] = useState<TextEntries | null>(null);
  // What is typed is kept per text, so moving between them loses nothing.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [at, setAt] = useState(STOPS[0].id);
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const panel = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    let live = true;
    call<{ entries: TextEntries }>(PATH).then((r) => { if (live) setEntries(r.entries); }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "Couldn't load the text."); });
    return () => { live = false; };
  }, [call]);
  // Opening a text moves focus to it: on a phone it replaces the list.
  useEffect(() => { if (open) panel.current?.focus(); }, [open]);

  const published = useMemo(() => publishedOf(entries ?? {}), [entries]);
  if (!entries) return error ? <p role="alert" className="text-sm text-jh-red">{error}</p> : <p className="animate-pulse text-jh-mute">Loading…</p>;

  const liveOf = (key: string) => published[key] ?? ALL_TEXT[key].original;
  const isTyped = (key: string) => typed[key] !== undefined && typed[key] !== (entries[key]?.draft ?? liveOf(key));
  const q = query.trim().toLowerCase();
  const isPending = (k: string) => entries[k]?.draft !== undefined || isTyped(k);
  // Searching or filtering looks on every page; picking a page on the map goes back to that one.
  const across = q !== "" || show !== "all", say = sayFrom(published);
  const matches = (k: string) => (show === "all" || (show === "edited" ? k in published : isPending(k)))
    && (!q || [ALL_TEXT[k].original, ALL_TEXT[k].where, liveOf(k), entries[k]?.draft ?? ""].some((s) => s.toLowerCase().includes(q)));
  // A text on two pages is found once, under the first of them.
  const groups = (across ? STOPS : STOPS.filter((s) => s.id === at))
    .map((s) => ({ key: s.id, path: pathTo(s.id, say), keys: keysAt(s.id).filter((k) => !across || (stopsOf(k)[0] === s && matches(k))) })).filter((g) => g.keys.length > 0);
  const go = (id: string) => { setAt(id); setQuery(""); setShow("all"); select(null); if ((list.current?.getBoundingClientRect().top ?? 0) < 0) list.current?.scrollIntoView(); };
  const map = { at: across ? null : at, onGo: go, say, isPending };

  function select(key: string | null) { setOpen(key); setError(null); setNotice(null); }
  const type = (key: string, value: string | undefined) => { setNotice(null); setTyped((t) => { const next = { ...t }; if (value === undefined) delete next[key]; else next[key] = value; return next; }); };

  async function save(key: string, action: TextAction, text: string | null, done: string) {
    setBusy(true); setError(null); setNotice(null);
    try {
      const saved = (await call<{ entries: TextEntries }>(PATH, { method: "PUT", body: JSON.stringify({ key, action, text, seen: entries?.[key]?.at ?? 0 }) })).entries;
      setEntries(saved);
      type(key, undefined); setNotice(done);
      if (action === "publish") showPublished(publishedOf(saved)); // this window's own menu
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); } finally { setBusy(false); }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 xl:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="hidden xl:sticky xl:top-6 xl:block xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto"><JourneyMap {...map} /></div>
      <section ref={list} aria-label="Text" className={`min-w-0 scroll-mt-6 space-y-4 ${open ? "hidden lg:block" : ""}`}>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <input type="search" aria-label="Find text" placeholder="Find the words you see on screen" className="field h-11 py-0 !pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="xl:hidden"><JourneySelect {...map} /></div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Show> size="sm" items={[{ key: "all", label: "All text" }, { key: "edited", label: "Changed" }, { key: "drafts", label: "Drafts" }]} value={show} onChange={setShow} label="Show" />
        </div>
        {groups.length === 0 && <div className="card p-6"><EmptyState title={q ? "No text matches" : show === "drafts" ? "No drafts" : "Nothing changed yet"} body={q ? "Try fewer words, or pick the page it is on." : show === "drafts" ? "Save a draft to finish a wording later. Members don’t see it." : "Every text still has its original wording."} /></div>}
        {groups.map((g) => (
          <div key={g.key} className="space-y-2">
            <h2 className={across ? "text-sm" : "text-lg"}>{g.path}</h2>
            <ul className="rows">
              {g.keys.map((k) => (
                <li key={k}>
                  <button type="button" onClick={() => select(k)} aria-current={open === k || undefined} className={`flex min-h-[44px] w-full items-center gap-3 px-2 py-2 text-left transition-colors duration-200 ease-out ${open === k ? "bg-jh-mist" : "hover:bg-jh-mist"}`}>
                    <span className="min-w-0 flex-1"><span className="block truncate text-ui text-jh-ink">{liveOf(k)}</span><span className="block truncate text-xs text-jh-mute">{ALL_TEXT[k].where}</span></span>
                    {k in published && <span className="pill-visible shrink-0">changed</span>}
                    {isPending(k) && <span className="pill-neutral shrink-0">{isTyped(k) ? "not saved" : "draft"}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      {open ? editor(open) : <div className="card hidden p-6 lg:block"><EmptyState title="Pick a text to change" body="Its original wording and a preview show here. Members see a change once you publish it." /></div>}
    </div>
  );

  function editor(key: string) {
    const def = ALL_TEXT[key], entry = entries?.[key], live = liveOf(key), draft = entry?.draft;
    const value = typed[key] ?? draft ?? live;
    const parsed = parseText(def, value);
    const next = "text" in parsed ? parsed.text : null;
    const tokens = tokensOf(def.original);
    return (
      <section aria-labelledby="ed-title" className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
        <button type="button" className="quiet min-h-[44px] self-start lg:hidden" onClick={() => select(null)}>← Back to the list</button>
        <form className="card space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); if (next && next !== live) void save(key, "publish", next, "Published. Members see it the next time they open or reload the app."); }}>
          <div>
            {stopsOf(key).map((s) => <p key={s.id} className="text-xs text-jh-mute">{pathTo(s.id, say)}</p>)}
            <h2 id="ed-title" ref={panel} tabIndex={-1} className="text-lg outline-none">{def.where}</h2>
          </div>
          <div><p className="label">Original</p><p className="fact break-words">{def.original}</p></div>
          <div>
            <label className="label" htmlFor="ed-text">New wording</label>
            <textarea id="ed-text" rows={def.max > 60 ? 3 : 1} className="field" value={value} onChange={(e) => type(key, e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!busy) e.currentTarget.form?.requestSubmit(); } }} aria-describedby="ed-help" aria-invalid={"problem" in parsed} />
            <p id="ed-help" className="mt-1.5 text-xs text-jh-mute">{value.trim().length} of {def.max} characters.{tokens.length > 0 && ` Keep ${tokens.map((t) => `{{${t}}}`).join(", ")}: the app fills it in.`}{key.startsWith("menu.") && " The page’s own heading, and other screens that mention this name, don’t change."}</p>
          </div>
          {("problem" in parsed || error) && <p role="alert" className="text-sm text-jh-red">{"problem" in parsed ? parsed.problem : error}</p>}
          {notice && <p role="status" className="text-sm text-rb-green-dark">{notice}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={busy || !next || next === live}>Publish</button>
            <button type="button" className="btn-secondary" disabled={busy || !next || next === live || next === draft} onClick={() => save(key, "draft", next, "Draft saved. Only editors see it.")}>Save draft</button>
            {isTyped(key) ? <button type="button" className="quiet" disabled={busy} onClick={() => type(key, undefined)}>Discard changes</button>
              : draft !== undefined ? <button type="button" className="quiet" disabled={busy} onClick={() => save(key, "draft", null, "Draft discarded.")}>Discard draft</button>
              : key in published && <button type="button" className="quiet" disabled={busy} onClick={() => save(key, "publish", null, "The original is back.")}>Restore the original</button>}
          </div>
          <Past key={`${key}:${entry?.at ?? 0}`}><History<string> call={call} id={key} show={(v) => v ?? `${def.original} (original)`} onUse={(v) => type(key, v ?? def.original)} /></Past>
        </form>
        <div className="space-y-2"><h3 className="text-sm text-jh-mute">Preview</h3><TextPreview textKey={key} text={{ ...published, [key]: next ?? live }} /></div>
      </section>
    );
  }
}

/** Earlier versions, read only when opened. */
export function Past({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="border-t border-jh-line pt-3">
      <button type="button" className="quiet" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? "Hide history" : "History"}</button>
      {shown && <div className="mt-3">{children}</div>}
    </div>
  );
}
