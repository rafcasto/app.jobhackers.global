"use client";

import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Copy, FileText, Upload, X } from "lucide-react";
import CareerOpsSlots, { useDrop, type SlotState } from "./CareerOpsSlots";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import { AI_EXPORT_PROMPT } from "@/lib/intake/aiExportPrompt";
import { CAREEROPS_FILES, INTAKE_TARGETS, SOURCE_KINDS, findTarget, guessKind, openQuestions, verbatimProposals, type Proposal, type SourceKind } from "@/lib/intake/targets";
import { PAGES, findPage, findSection } from "@/lib/compass/sections";
import type { Workbook } from "@/lib/pipeline/types";

// Intake (career-ops' intake mode, on the web): documents in → proposals per profile / CV / story bank field →
// the member ticks → the workbook is written. Three sections on one page, in the order they happen.
// The one red on this page is whichever step is next: Propose while there are no proposals, Apply once there are.

interface Source { id: string; name: string; kind: SourceKind; text: string; hash: string; seenAt?: string }
interface IntakeState { sources?: Record<string, { name: string; kind: SourceKind; at: string; fields: number }> }
type Draft = Proposal & { key: string; on: boolean; current: string };

const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))).map((b) => b.toString(16).padStart(2, "0")).join("");
/** The member's saved cv.md as a document: Targets and the rest of the profile are read from it, never cv.md itself. */
export const SAVED_CV_NAME = "Your saved CV (cv.md)";
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function IntakeView() {
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: workbook } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: ledger } = useLiveDoc<IntakeState>(uid ? paths.intake(uid) : null);
  const [sources, setSources] = useState<Source[]>([]);
  // Files being read: a slot's shows in its slot, any other in the documents list.
  const [reading, setReading] = useState<{ name: string; slot?: SourceKind }[]>([]);
  const [slotErrors, setSlotErrors] = useState<Partial<Record<SourceKind, string>>>({});
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState({ name: "", kind: "cv" as SourceKind, text: "" });
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "proposing" | "applying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ fields: number; sections: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const questions = useMemo(() => openQuestions(workbook), [workbook]);

  const addSource = useCallback(async (name: string, kind: SourceKind, text: string, replaceKind = false) => {
    const hash = await sha256(text);
    setSources((s) => {
      // A career-ops slot holds one file: a new one replaces the last.
      const kept = replaceKind ? s.filter((x) => x.kind !== kind) : s;
      return kept.some((x) => x.hash === hash) ? kept : [...kept, { id: `${hash.slice(0, 8)}-${Date.now()}`, name, kind, text, hash, seenAt: ledger?.sources?.[hash]?.at }];
    });
  }, [ledger]);
  const savedCv = (workbook?.["master-cv"]?.cv ?? "").trim();
  const addSavedCv = useCallback(() => { if (savedCv) void addSource(SAVED_CV_NAME, "cv", savedCv); }, [savedCv, addSource]);
  // /intake?from=cv — the CV page's "Fill my profile from this CV": the saved cv.md arrives as the first document.
  const autoAdded = useRef(false);
  useEffect(() => {
    if (autoAdded.current || !savedCv || new URLSearchParams(window.location.search).get("from") !== "cv") return;
    autoAdded.current = true; addSavedCv();
  }, [savedCv, addSavedCv]);

  /** `slot`: the file was added to one of career-ops' three slots, so it is that kind, whatever its name says. */
  async function onFiles(list: FileList | null, slot?: SourceKind) {
    if (!user || !list?.length) return;
    setError(null);
    if (slot) setSlotErrors((x) => ({ ...x, [slot]: undefined }));
    for (const file of Array.from(list)) {
      const kind = slot ?? guessKind(file.name);
      // A career-ops file named as such lands in its slot, even from Add files.
      const into = slot ?? (isSlotKind(kind) ? kind : undefined);
      setReading((r) => [...r, { name: file.name, slot: into }]);
      try {
        const token = await user.getIdToken();
        const fd = new FormData(); fd.append("file", file);
        const res = await fetch("/api/intake/extract", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: fd });
        if (!res.ok) throw new Error(await res.text());
        const { text } = (await res.json()) as { text: string };
        await addSource(file.name, kind, text, !!into);
      } catch (e) {
        const msg = e instanceof Error && e.message ? e.message : `Couldn't read ${file.name}.`;
        if (into) setSlotErrors((x) => ({ ...x, [into]: msg })); else setError(msg);
      }
      finally { setReading((r) => r.filter((n) => n.name !== file.name)); }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function addPaste() {
    if (!paste.text.trim()) return;
    await addSource(paste.name.trim() || `${SOURCE_KINDS.find((k) => k.key === paste.kind)?.label ?? "Pasted"} (pasted)`, paste.kind, paste.text.trim(), isSlotKind(paste.kind));
    setPaste({ name: "", kind: "cv", text: "" }); setPasting(false);
  }

  async function propose() {
    if (!user || sources.length === 0) return;
    setPhase("proposing"); setError(null); setApplied(null);
    const order = new Map(INTAKE_TARGETS.map((t, i) => [`${t.section}.${t.field}`, i]));
    const toDrafts = (ps: Proposal[]): Draft[] => ps
      .map((p) => { const current = (workbook?.[p.section]?.[p.field] ?? "").trim(); return { ...p, key: `${p.section}.${p.field}`, current, on: !current && p.confidence !== "low" }; })
      .sort((a, b) => (order.get(a.key) ?? 999) - (order.get(b.key) ?? 999));
    // career-ops' cv.md and article-digest.md are copied word for word, before (and whatever happens to) the model's read.
    const copied = verbatimProposals(sources, workbook);
    const copiedKeys = new Set(copied.map((p) => `${p.section}.${p.field}`));
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/intake/propose", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ sources: sources.map(({ name, kind, text }) => ({ name, kind, text })), current: workbook ?? {} }) });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { proposals: Proposal[]; unknown: string[] };
      // cv.md read back into cv.md proposes nothing new: drop it when the saved CV is the only CV in.
      const onlySavedCv = !sources.some((s) => (s.kind === "cv" || s.kind === "careerops-cv") && s.name !== SAVED_CV_NAME) && sources.some((s) => s.name === SAVED_CV_NAME);
      setDrafts(toDrafts([...copied, ...data.proposals.filter((p) => !copiedKeys.has(`${p.section}.${p.field}`) && !(onlySavedCv && p.section === "master-cv"))]));
      setUnknown(data.unknown ?? []);
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "The import didn't complete."}${copied.length ? " The files copied as-is are below." : ""}`);
      if (copied.length) setDrafts(toDrafts(copied));
    }
    finally { setPhase("idle"); }
  }

  async function apply() {
    if (!uid || !drafts) return;
    const chosen = drafts.filter((d) => d.on && d.value.trim());
    if (chosen.length === 0) return;
    setPhase("applying"); setError(null);
    try {
      const patch: Record<string, Record<string, string>> = {};
      for (const d of chosen) (patch[d.section] ??= {})[d.field] = d.value.trim();
      await mergeDoc(paths.workbook(uid), patch);
      void recordSourceChanges(uid, Object.keys(patch));
      const at = new Date().toISOString();
      const led: Record<string, { name: string; kind: SourceKind; at: string; fields: number }> = {};
      for (const s of sources) led[s.hash] = { name: s.name, kind: s.kind, at, fields: chosen.filter((d) => d.source === s.name).length };
      await mergeDoc(paths.intake(uid), { sources: led, lastRunAt: at });
      setApplied({ fields: chosen.length, sections: [...new Set(chosen.map((d) => d.section))] });
      setDrafts((ds) => ds ? ds.filter((d) => !d.on || !d.value.trim()) : ds);
      setSources((s) => s.map((x) => ({ ...x, seenAt: at })));
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't write to your profile."); }
    finally { setPhase("idle"); }
  }

  async function copyPrompt() {
    try { await navigator.clipboard.writeText(AI_EXPORT_PROMPT); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Couldn't copy — select the prompt and copy it by hand."); }
  }

  const slotState = useMemo(() => Object.fromEntries(CAREEROPS_FILES.map((f) => {
    const have = sources.find((x) => x.kind === f.kind), rd = reading.find((x) => x.slot === f.kind);
    const st: SlotState = { name: rd?.name ?? have?.name, chars: have?.text.length, reading: !!rd, error: slotErrors[f.kind] ?? null };
    return [f.kind, st];
  })) as Partial<Record<SourceKind, SlotState>>, [sources, reading, slotErrors]);
  const others = sources.filter((x) => !isSlotKind(x.kind));
  const othersReading = reading.filter((x) => !x.slot);
  const anyDrop = useDrop((list) => void onFiles(list));

  const chosen = drafts?.filter((d) => d.on && d.value.trim()).length ?? 0;
  const hasDrafts = !!drafts && drafts.length > 0;
  const grouped = useMemo(() => {
    if (!drafts) return [];
    const out: { page: string; pageLabel: string; sections: { key: string; label: string; href: string; items: Draft[] }[] }[] = [];
    for (const d of drafts) {
      const t = findTarget(d.section, d.field)!; const sec = findSection(d.section)!; const page = findPage(sec.page)!;
      let g = out.find((x) => x.page === page.key); if (!g) { g = { page: page.key, pageLabel: page.label, sections: [] }; out.push(g); }
      let s = g.sections.find((x) => x.key === d.section); if (!s) { s = { key: d.section, label: sec.label, href: t.href, items: [] }; g.sections.push(s); }
      s.items.push(d);
    }
    return out;
  }, [drafts]);

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Profile" title="Import what you already have" intro="Bring in what you already have — your career-ops files, your CV, your LinkedIn export, a diploma, a reference letter, what an AI assistant remembers about you. Each becomes proposals for your Profile, CV and Story bank. Nothing is written until you tick it." />

      {/* ---- 1 · Documents ---- */}
      <section className="space-y-3" aria-labelledby="in-docs">
        <SectionHeading count={sources.length || undefined}>Documents</SectionHeading>
        <div className="card space-y-4 p-6">
          <CareerOpsSlots files={CAREEROPS_FILES} state={slotState}
            onFile={(kind, file) => { const dt = new DataTransfer(); dt.items.add(file); void onFiles(dt.files, kind); }}
            onRemove={(kind) => { setSources((all) => all.filter((x) => x.kind !== kind)); setSlotErrors((x) => ({ ...x, [kind]: undefined })); }} />

          <div {...anyDrop.handlers} className={`-mx-3 space-y-3 rounded-md border px-3 py-4 transition-colors duration-200 ease-out ${anyDrop.over ? "border-jh-ink bg-jh-mist" : "border-transparent border-t-jh-line"}`}>
            <p className="section-label">Or any other document</p>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileRef} type="file" multiple accept=".pdf,.docx,.md,.txt,.tex,application/pdf,text/plain,text/markdown" className="sr-only" id="in-file" onChange={(e) => onFiles(e.target.files)} />
              <label htmlFor="in-file" className="btn-secondary btn-sm cursor-pointer"><Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Add files</label>
              {savedCv && !sources.some((s) => s.name === SAVED_CV_NAME) && <button type="button" onClick={addSavedCv} className="btn-secondary btn-sm"><FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Use my saved CV</button>}
              <button type="button" onClick={() => setPasting((v) => !v)} className="btn-secondary btn-sm" aria-expanded={pasting}><FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Paste text</button>
              <span className="text-sm text-jh-mute">{anyDrop.over ? "Drop to add" : "or drop files here"}</span>
              <button type="button" onClick={() => setShowPrompt((v) => !v)} className="quiet ml-auto" aria-expanded={showPrompt}>Get an AI assistant&rsquo;s export</button>
            </div>
            <p className="max-w-prose text-sm text-jh-mute">Your CV, a LinkedIn export, a diploma, a reference letter. Every slot and button takes .pdf, .docx, .md or .txt up to 8 MB — a Word copy of a Markdown file keeps its headings, lists and tables; a scanned PDF has no text, so paste it instead. Files stay in this tab until you apply.</p>
          </div>

          {showPrompt && (
            <div className="space-y-2 rounded-sm bg-jh-mist p-4">
              <p className="text-sm text-jh-body">Turn on the assistant&rsquo;s memory, open a new chat, paste this prompt, reply <Mono className="text-jh-ink">continue</Mono> until it writes END OF EXPORT. Save the whole answer as one .md or .txt and add it here as an <span className="font-semibold text-jh-ink">AI assistant export</span>. Every line it writes is a lead to confirm, not a fact.</p>
              <div className="flex items-center gap-3">
                <button type="button" onClick={copyPrompt} className="btn-secondary btn-sm"><Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {copied ? "Copied" : "Copy the prompt"}</button>
                <details className="text-sm"><summary className="quiet cursor-pointer">Read it</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap font-mono text-xs text-jh-body">{AI_EXPORT_PROMPT}</pre></details>
              </div>
            </div>
          )}

          {pasting && (
            <div className="space-y-3 border-t border-jh-line pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label" htmlFor="in-pname">Name</label><input id="in-pname" className="field h-11 py-0" value={paste.name} onChange={(e) => setPaste({ ...paste, name: e.target.value })} placeholder="My CV, March" /></div>
                <div><label className="label" htmlFor="in-pkind">What is it</label><select id="in-pkind" className="field h-11 py-0" value={paste.kind} onChange={(e) => setPaste({ ...paste, kind: e.target.value as SourceKind })}>{SOURCE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select></div>
              </div>
              <div><label className="label" htmlFor="in-ptext">The text</label><textarea id="in-ptext" className="field resize-none text-ui" rows={10} value={paste.text} onChange={(e) => setPaste({ ...paste, text: e.target.value })} placeholder="Paste the whole document." /></div>
              <div className="flex gap-2"><button type="button" onClick={addPaste} disabled={!paste.text.trim()} className="btn-secondary btn-sm">Add</button><button type="button" onClick={() => setPasting(false)} className="quiet">Cancel</button></div>
            </div>
          )}

          {(others.length > 0 || othersReading.length > 0) && (
            <ol className="rows border-t border-jh-line pt-2" aria-label="Documents added">
              {othersReading.map((n) => <li key={`r-${n.name}`} className="row grid-cols-[minmax(0,1fr)]"><p role="status" className="truncate text-sm text-jh-mute animate-pulse">Reading {n.name}…</p></li>)}
              {others.map((s) => (
                <li key={s.id} className="row grid-cols-[minmax(0,1fr)_auto_auto] items-center">
                  <div className="min-w-0">
                    <p className="truncate font-display text-ui font-semibold text-jh-ink">{s.name}</p>
                    <p className="truncate text-sm text-jh-mute"><Mono>{s.text.length.toLocaleString()}</Mono> characters{s.seenAt && <> · brought in {fmtDay(s.seenAt)} — proposes again only if you run it</>}</p>
                  </div>
                  <select aria-label={`What ${s.name} is`} className="field h-9 w-auto py-0 text-sm" value={s.kind} onChange={(e) => setSources((all) => all.map((x) => x.id === s.id ? { ...x, kind: e.target.value as SourceKind } : x))}>{SOURCE_KINDS.filter((k) => !isSlotKind(k.key)).map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</select>
                  <button type="button" onClick={() => setSources((all) => all.filter((x) => x.id !== s.id))} className="icon-btn" aria-label={`Remove ${s.name}`}><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
                </li>
              ))}
            </ol>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={propose} disabled={sources.length === 0 || phase !== "idle" || reading.length > 0} className={hasDrafts ? "btn-secondary" : "btn-primary"}>
              {phase === "proposing" ? "Reading your documents…" : hasDrafts ? "Propose again" : sources.length > 1 ? `Propose from ${sources.length} documents` : "Propose from this document"}
            </button>
            {sources.length === 0 && <p className="text-sm text-jh-mute">Add a document first.</p>}
          </div>
        </div>
        <p className="text-xs text-jh-mute">What each kind feeds: {SOURCE_KINDS.filter((k) => k.key !== "other").map((k) => `${k.label} → ${k.feeds}`).join(" · ")}.</p>
      </section>

      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {applied && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-rb-green-dark">
          <Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {applied.fields} field{applied.fields === 1 ? "" : "s"} written across {applied.sections.length} section{applied.sections.length === 1 ? "" : "s"}.
          {applied.sections.slice(0, 4).map((k) => { const s = findSection(k)!; const pg = findPage(s.page)!; return <Link key={k} href={`${pg.href}?section=${k}`} className="link">{pg.label} › {s.label}</Link>; })}
        </p>
      )}

      {/* ---- 2 · Proposals ---- */}
      {drafts !== null && (
        <section className="space-y-4" aria-labelledby="in-props">
          <SectionHeading count={drafts.length} right={hasDrafts ? <span className="text-sm text-jh-mute"><Mono className="text-jh-ink">{chosen}</Mono> ticked</span> : undefined}>Proposals</SectionHeading>
          {!hasDrafts ? (
            <div className="card p-6"><EmptyState title="Nothing new to propose" body="The documents don't support any field that isn't already filled the same way. Add another document, or go answer the questions below." /></div>
          ) : (
            <>
              <p className="max-w-prose text-sm text-jh-mute">Ticked by default: what a document states directly and nothing is there yet. Unticked: inferences, and anything that would replace a value you already have — those show what&rsquo;s there now so you can choose. Edit any value before applying.</p>
              <div className="flex flex-wrap gap-3 text-sm">
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: true })))} className="quiet">Tick all</button>
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: false })))} className="quiet">Untick all</button>
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: !d.current && d.confidence !== "low" })))} className="quiet">Back to the defaults</button>
              </div>
              {grouped.map((g) => (
                <div key={g.page} className="space-y-3">
                  <h3 className="text-lg">{PAGES.find((p) => p.key === g.page)?.group === "search" ? "Search" : "Profile"} › {g.pageLabel}</h3>
                  {g.sections.map((s) => (
                    <div key={s.key} className="card p-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="section-label">{s.label}</p>
                        <Link href={s.href} className="quiet text-xs">Open the section <ChevronRight className="inline h-3 w-3" aria-hidden /></Link>
                      </div>
                      <ol className="rows mt-2">
                        {s.items.map((d) => {
                          const t = findTarget(d.section, d.field)!;
                          const rows = Math.min(16, Math.max(t.kind === "text" ? 1 : 3, d.value.split("\n").length + 1));
                          return (
                            <li key={d.key} className="py-3 first:pt-1 last:pb-1">
                              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                                <input type="checkbox" id={`p-${d.key}`} className="mt-1 h-4 w-4 accent-jh-ink" checked={d.on} onChange={(e) => setDrafts((ds) => ds!.map((x) => x.key === d.key ? { ...x, on: e.target.checked } : x))} />
                                <div className="min-w-0 space-y-2">
                                  <label htmlFor={`p-${d.key}`} className="flex flex-wrap items-center gap-2 font-display text-ui font-semibold text-jh-ink">
                                    {t.label}
                                    <span className="pill-neutral">{d.confidence}</span>
                                    <span className="font-body text-xs font-normal text-jh-mute">from {d.source}</span>
                                    {d.current && <span className="font-body text-xs font-normal text-jh-mute">· replaces what&rsquo;s there</span>}
                                  </label>
                                  <textarea aria-label={`${t.label} — proposed value`} className={`field text-ui ${t.kind === "text" ? "h-11 py-2" : ""} ${t.field === "cv" || t.field === "digest" ? "font-mono text-xs" : ""}`} rows={rows} value={d.value} onChange={(e) => setDrafts((ds) => ds!.map((x) => x.key === d.key ? { ...x, value: e.target.value } : x))} />
                                  {d.current && <details className="text-sm"><summary className="quiet cursor-pointer">What&rsquo;s there now</summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-sm bg-jh-mist p-3 font-body text-sm text-jh-body">{d.current}</pre></details>}
                                  {d.note && <p className="text-sm text-jh-mute">{d.note}</p>}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={apply} disabled={chosen === 0 || phase !== "idle"} className="btn-primary">{phase === "applying" ? "Writing…" : `Apply ${chosen} to my profile`}</button>
                <p className="text-sm text-jh-mute">Written field by field; everything you didn&rsquo;t tick stays as it is.</p>
              </div>
            </>
          )}
          {unknown.length > 0 && (
            <div className="space-y-1">
              <p className="section-label">What no document said</p>
              <ul className="list-disc pl-5 text-sm text-jh-body">{unknown.map((u) => <li key={u}>{u}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      {/* ---- 3 · The questions only you can answer ---- */}
      <section className="space-y-3" aria-labelledby="in-q">
        <SectionHeading count={questions.length || undefined}>{questions.length === 0 ? "Every onboarding question answered" : "What only you can answer"}</SectionHeading>
        <p className="max-w-prose text-sm text-jh-mute">The basics needed to score a posting, then the questions that make the evaluation filter like a recruiter who knows you. A document rarely answers them. Each one opens its section.</p>
        {questions.length > 0 && (
          <ol className="rows">
            {questions.map((q) => (
              <li key={`${q.section}.${q.field}`} className="row grid-cols-[minmax(0,1fr)_auto]">
                <Link href={q.href} className="min-w-0 -mx-2 rounded-sm px-2 py-1 transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                  <span className="block truncate font-display text-ui font-semibold text-jh-ink">{q.q}</span>
                  <span className="block truncate text-sm text-jh-mute">{q.pageLabel} › {q.sectionLabel}{q.step === "basics" ? " · needed to score a posting" : ""}</span>
                </Link>
                <ChevronRight className="h-4 w-4 text-jh-mute-2" strokeWidth={1.5} aria-hidden />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const isSlotKind = (k: SourceKind) => CAREEROPS_FILES.some((f) => f.kind === k);
