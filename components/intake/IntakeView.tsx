"use client";

import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import CareerOpsSlots, { type SlotState } from "./CareerOpsSlots";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { EmptyState, Mono, SectionHeading } from "@/components/pipeline/shared";
import { ARTEFACT_FILES, CAREEROPS_FILES, IMPORT_TARGETS, PROFILE_FILES, YAML_KINDS, findImportTarget, guessKind, openQuestions, verbatimProposals, type Proposal, type SourceKind } from "@/lib/intake/targets";
import { YamlImportError, yamlProposals } from "@/lib/intake/yamlImport";
import { findPage, findSection } from "@/lib/compass/sections";
import { ARTEFACTS_IMPORT_HREF, ARTEFACTS_LABEL as ARTEFACTS_EYEBROW } from "@/lib/nav";
import type { Workbook } from "@/lib/pipeline/types";
import { Word } from "@/components/intake/Word";

// Intake (career-ops' intake mode, on the web): documents in → proposals per profile / CV / story bank field →
// the member ticks → the workbook is written. Three sections on one page, in the order they happen.
// Two pages, one engine, one workbook:
//   - True North › Import ("profile"): profile.yml and portals.yml, read key by key (lib/intake/yamlImport.ts), and
//     _profile.md, read by the model only for the fields profile.yml leaves empty.
//   - Artefacts › Import ("artefacts"): cv.md and article-digest.md (copied as-is). Their Narrative and Targets
//     proposals only fill blanks: profile.yml is the source of truth for those pages.
// Both pages upload the same way: one slot per career-ops file, one file per slot (CareerOpsSlots).
// The one red on this page is whichever step is next: Propose while there are no proposals, Apply once there are.

interface Source { id: string; name: string; kind: SourceKind; text: string; hash: string; seenAt?: string }
interface IntakeState { sources?: Record<string, { name: string; kind: SourceKind; at: string; fields: number }> }
type Draft = Proposal & { key: string; on: boolean; current: string };

const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))).map((b) => b.toString(16).padStart(2, "0")).join("");
/** The member's saved cv.md as a document: Targets and the rest of the profile are read from it, never cv.md itself. */
export const SAVED_CV_NAME = "Your saved CV (cv.md)";

export type IntakeVariant = "profile" | "artefacts";
/** The pages whose filled fields Artefacts › Import never proposes over (they come from profile.yml). */
const YAML_OWNED_PAGES = new Set(["narrative", "true-north"]);

export default function IntakeView({ variant }: { variant: IntakeVariant }) {
  const isProfile = variant === "profile";
  const slotFiles = isProfile ? PROFILE_FILES : ARTEFACT_FILES;
  const { user } = useAuth();
  const uid = user?.uid;
  const { data: workbook } = useLiveDoc<Workbook>(uid ? paths.workbook(uid) : null);
  const { data: ledger } = useLiveDoc<IntakeState>(uid ? paths.intake(uid) : null);
  const [sources, setSources] = useState<Source[]>([]);
  // Files being read, each in its slot.
  const [reading, setReading] = useState<{ name: string; slot: SourceKind }[]>([]);
  const [slotErrors, setSlotErrors] = useState<Partial<Record<SourceKind, string>>>({});
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "proposing" | "applying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ fields: number; sections: string[] } | null>(null);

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
  // The saved CV goes into the cv.md slot: copied as-is it changes nothing, and the model reads the rest of the profile from it.
  const addSavedCv = useCallback(() => {
    if (!savedCv) return;
    setSlotErrors((x) => ({ ...x, "careerops-cv": undefined }));
    void addSource(SAVED_CV_NAME, "careerops-cv", savedCv, true);
  }, [savedCv, addSource]);
  // ?from=cv — the CV page's "Fill my profile from this CV": the saved cv.md arrives as the first document. An old
  // /intake?from=cv link (True North › Import) goes on to Artefacts › Import, where documents now come in.
  const autoAdded = useRef(false);
  useEffect(() => {
    if (isProfile && new URLSearchParams(window.location.search).get("from") === "cv") window.location.replace(`${ARTEFACTS_IMPORT_HREF}?from=cv`);
  }, [isProfile]);
  useEffect(() => {
    if (isProfile || autoAdded.current || !savedCv || new URLSearchParams(window.location.search).get("from") !== "cv") return;
    autoAdded.current = true; addSavedCv();
  }, [isProfile, savedCv, addSavedCv]);

  /** A file dropped on one of career-ops' slots is that kind, whatever its name says — unless its name says it's
   *  a career-ops file that belongs on the other import page: say where it goes instead. */
  async function onFile(slot: SourceKind, file: File) {
    if (!user) return;
    setError(null); setSlotErrors((x) => ({ ...x, [slot]: undefined }));
    const named = guessKind(file.name);
    if (isSlotKind(named) && named !== slot && !slotFiles.some((f) => f.kind === named)) {
      const f = CAREEROPS_FILES.find((x) => x.kind === named)!;
      setSlotErrors((x) => ({ ...x, [slot]: `${file.name} looks like your ${f.file}. Add it under ${PROFILE_FILES.includes(f) ? "True North › Import" : "Artefacts › Import"}.` }));
      return;
    }
    setReading((r) => [...r, { name: file.name, slot }]);
    try {
      const token = await user.getIdToken();
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/intake/extract", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: fd });
      if (!res.ok) throw new Error(await res.text());
      const { text } = (await res.json()) as { text: string };
      await addSource(file.name, slot, text, true);
    } catch (e) {
      setSlotErrors((x) => ({ ...x, [slot]: e instanceof Error && e.message ? e.message : `Couldn't read ${file.name}.` }));
    }
    finally { setReading((r) => r.filter((n) => n.slot !== slot)); }
  }

  async function propose() {
    if (!user || sources.length === 0) return;
    setPhase("proposing"); setError(null); setApplied(null);
    const order = new Map(IMPORT_TARGETS.map((t, i) => [`${t.section}.${t.field}`, i]));
    const toDrafts = (ps: Proposal[]): Draft[] => ps
      .map((p) => { const current = (workbook?.[p.section]?.[p.field] ?? "").trim(); return { ...p, key: `${p.section}.${p.field}`, current, on: !current && p.confidence !== "low" }; })
      .sort((a, b) => (order.get(a.key) ?? 999) - (order.get(b.key) ?? 999));
    // career-ops' cv.md and article-digest.md are copied word for word, and profile.yml / portals.yml key by key,
    // before (and whatever happens to) the model's read.
    let fromYaml: Proposal[];
    try { fromYaml = yamlProposals(sources, workbook); }
    catch (e) { setError(e instanceof YamlImportError ? e.message : "Couldn't read your YAML file."); setPhase("idle"); return; }
    const copied = [...verbatimProposals(sources, workbook), ...fromYaml];
    const copiedKeys = new Set(copied.map((p) => `${p.section}.${p.field}`));
    // Everything a YAML file says, even what matches the saved value: the model never proposes over it.
    const yamlKeys = new Set(yamlKeysOf(sources));
    const forModel = sources.filter((s) => !YAML_KINDS.includes(s.kind));
    /** Duplicates dropped: a field the files above already fill, and on Artefacts a filled Narrative / Targets field. */
    const keep = (p: Proposal) => {
      const k = `${p.section}.${p.field}`;
      if (copiedKeys.has(k) || yamlKeys.has(k)) return false;
      if (!isProfile && YAML_OWNED_PAGES.has(findSection(p.section)?.page ?? "") && (workbook?.[p.section]?.[p.field] ?? "").trim()) return false;
      return true;
    };
    if (forModel.length === 0) { setDrafts(toDrafts(copied)); setUnknown([]); setPhase("idle"); return; }
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/intake/propose", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ sources: forModel.map(({ name, kind, text }) => ({ name, kind, text })), current: workbook ?? {} }) });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as { proposals: Proposal[]; unknown: string[] };
      // cv.md read back into cv.md proposes nothing new: drop it when the saved CV is the only CV in.
      const onlySavedCv = !sources.some((s) => (s.kind === "cv" || s.kind === "careerops-cv") && s.name !== SAVED_CV_NAME) && sources.some((s) => s.name === SAVED_CV_NAME);
      setDrafts(toDrafts([...copied, ...data.proposals.filter((p) => keep(p) && !(onlySavedCv && p.section === "master-cv"))]));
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

  const slotState = useMemo(() => Object.fromEntries(slotFiles.map((f) => {
    const have = sources.find((x) => x.kind === f.kind), rd = reading.find((x) => x.slot === f.kind);
    const st: SlotState = { name: rd?.name ?? have?.name, chars: have?.text.length, reading: !!rd, error: slotErrors[f.kind] ?? null };
    return [f.kind, st];
  })) as Partial<Record<SourceKind, SlotState>>, [slotFiles, sources, reading, slotErrors]);

  const chosen = drafts?.filter((d) => d.on && d.value.trim()).length ?? 0;
  const hasDrafts = !!drafts && drafts.length > 0;
  const grouped = useMemo(() => {
    if (!drafts) return [];
    const out: { page: string; pageLabel: string; sections: { key: string; label: string; href: string; items: Draft[] }[] }[] = [];
    for (const d of drafts) {
      const t = findImportTarget(d.section, d.field)!; const sec = findSection(d.section)!; const page = findPage(sec.page)!;
      let g = out.find((x) => x.page === page.key); if (!g) { g = { page: page.key, pageLabel: page.label, sections: [] }; out.push(g); }
      let s = g.sections.find((x) => x.key === d.section); if (!s) { s = { key: d.section, label: sec.label, href: t.href, items: [] }; g.sections.push(s); }
      s.items.push(d);
    }
    return out;
  }, [drafts]);

  return (
    <div className="space-y-10">
      {isProfile
        ? <PageHeader eyebrow="True North" title="Import your profile and search files" intro="profile.yml fills Narrative and Targets, portals.yml fills Target companies, key by key. _profile.md fills only what profile.yml leaves empty. Your CV, article digest and other documents go under Artefacts › Import. Nothing is written until you tick it." />
        : <PageHeader eyebrow={ARTEFACTS_EYEBROW} title="Import your CV and article digest" intro="cv.md is copied into your CV and article-digest.md into your Article digest, word for word. Your CV also fills any blank Narrative or Targets field. Your profile.yml goes under True North › Import. Nothing is written until you tick it." />}

      {/* ---- 1 · Documents: the same slots on both import pages ---- */}
      <section className="space-y-3" aria-labelledby="in-docs">
        <SectionHeading count={sources.length || undefined}><Word k="artefacts.import.documents" /></SectionHeading>
        <div className="card space-y-4 p-6">
          <CareerOpsSlots title={isProfile ? "Your profile and search: add three files" : "Your materials: add two files"} files={slotFiles} state={slotState}
            onFile={(kind, file) => void onFile(kind, file)}
            onRemove={(kind) => { setSources((all) => all.filter((x) => x.kind !== kind)); setSlotErrors((x) => ({ ...x, [kind]: undefined })); }}
            footer={!isProfile && savedCv && !sources.some((s) => s.kind === "careerops-cv") && !reading.some((r) => r.slot === "careerops-cv")
              ? <p className="text-sm text-jh-mute"><Word k="artefacts.import.already-saved-a-cv-here" />{" "}<button type="button" onClick={addSavedCv} className="link text-sm"><Word k="artefacts.import.use-my-saved-cv-as-cv" /></button></p>
              : undefined} />

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={propose} disabled={sources.length === 0 || phase !== "idle" || reading.length > 0} className={hasDrafts ? "btn-secondary" : "btn-primary"}>
              {phase === "proposing" ? <Word k="artefacts.import.reading-your-files" /> : hasDrafts ? <Word k="artefacts.import.propose-again" /> : sources.length > 1 ? <Word k="artefacts.import.propose-from-files" v={{ count: String(sources.length) }} /> : <Word k="artefacts.import.propose-from-this-file" />}
            </button>
            {sources.length === 0 && <p className="text-sm text-jh-mute"><Word k="artefacts.import.add-a-file-first" /></p>}
          </div>
        </div>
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
          <SectionHeading count={drafts.length} right={hasDrafts ? <span className="text-sm text-jh-mute"><Mono className="text-jh-ink">{chosen}</Mono> ticked</span> : undefined}><Word k="artefacts.import.proposals" /></SectionHeading>
          {!hasDrafts ? (
            <div className="card p-6"><EmptyState title="Nothing new to propose" body="The documents don't support any field that isn't already filled the same way. Add another document, or go answer the questions below." /></div>
          ) : (
            <>
              <p className="max-w-prose text-sm text-jh-mute"><Word k="artefacts.import.ticked-by-default-what-a-document" /></p>
              <div className="flex flex-wrap gap-3 text-sm">
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: true })))} className="quiet"><Word k="artefacts.import.tick-all" /></button>
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: false })))} className="quiet"><Word k="artefacts.import.untick-all" /></button>
                <button type="button" onClick={() => setDrafts((ds) => ds!.map((d) => ({ ...d, on: !d.current && d.confidence !== "low" })))} className="quiet"><Word k="artefacts.import.back-to-the-defaults" /></button>
              </div>
              {grouped.map((g) => (
                <div key={g.page} className="space-y-3">
                  <h3 className="text-lg">{findPage(g.page)?.group === "materials" ? ARTEFACTS_EYEBROW : <Word k="artefacts.import.true-north" />} › {g.pageLabel}</h3>
                  {g.sections.map((s) => (
                    <div key={s.key} className="card p-6">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="section-label">{s.label}</p>
                        <Link href={s.href} className="quiet text-xs"><Word k="artefacts.import.open-the-section" />{" "}<ChevronRight className="inline h-3 w-3" aria-hidden /></Link>
                      </div>
                      <ol className="rows mt-2">
                        {s.items.map((d) => {
                          const t = findImportTarget(d.section, d.field)!;
                          const rows = Math.min(16, Math.max(t.kind === "text" ? 1 : 3, d.value.split("\n").length + 1));
                          return (
                            <li key={d.key} className="py-3 first:pt-1 last:pb-1">
                              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                                <input type="checkbox" id={`p-${d.key}`} className="mt-1 h-4 w-4 accent-jh-ink" checked={d.on} onChange={(e) => setDrafts((ds) => ds!.map((x) => x.key === d.key ? { ...x, on: e.target.checked } : x))} />
                                <div className="min-w-0 space-y-2">
                                  <label htmlFor={`p-${d.key}`} className="flex flex-wrap items-center gap-2 font-display text-ui font-semibold text-jh-ink">
                                    {t.label}
                                    <span className="pill-neutral">{d.confidence}</span>
                                    <span className="font-body text-xs font-normal text-jh-mute"><Word k="artefacts.import.from" v={{ source: d.source }} /></span>
                                    {d.current && <span className="font-body text-xs font-normal text-jh-mute"><Word k="artefacts.import.replaces-whats-there" /></span>}
                                  </label>
                                  <textarea aria-label={`${t.label} — proposed value`} className={`field text-ui ${t.kind === "text" ? "h-11 py-2" : ""} ${t.field === "cv" || t.field === "digest" ? "font-mono text-xs" : ""}`} rows={rows} value={d.value} onChange={(e) => setDrafts((ds) => ds!.map((x) => x.key === d.key ? { ...x, value: e.target.value } : x))} />
                                  {d.current && <details className="text-sm"><summary className="quiet cursor-pointer"><Word k="artefacts.import.whats-there-now" /></summary><pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-sm bg-jh-mist p-3 font-body text-sm text-jh-body">{d.current}</pre></details>}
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
                <button type="button" onClick={apply} disabled={chosen === 0 || phase !== "idle"} className="btn-primary">{phase === "applying" ? <Word k="artefacts.import.writing" /> : <Word k="artefacts.import.apply-to-my-profile" v={{ number: String(chosen) }} />}</button>
                <p className="text-sm text-jh-mute">Written field by field; everything you didn&rsquo;t tick stays as it is.</p>
              </div>
            </>
          )}
          {unknown.length > 0 && (
            <div className="space-y-1">
              <p className="section-label"><Word k="artefacts.import.what-no-document-said" /></p>
              <ul className="list-disc pl-5 text-sm text-jh-body">{unknown.map((u) => <li key={u}>{u}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      {/* ---- 3 · The questions only you can answer (Artefacts › Import, with the documents that rarely answer them) ---- */}
      {!isProfile && <section className="space-y-3" aria-labelledby="in-q">
        <SectionHeading count={questions.length || undefined}>{questions.length === 0 ? <Word k="artefacts.import.every-onboarding-question-answered" /> : <Word k="artefacts.import.what-only-you-can-answer" />}</SectionHeading>
        <p className="max-w-prose text-sm text-jh-mute"><Word k="artefacts.import.the-basics-needed-to-score-a" /></p>
        {questions.length > 0 && (
          <ol className="rows">
            {questions.map((q) => (
              <li key={`${q.section}.${q.field}`} className="row grid-cols-[minmax(0,1fr)_auto]">
                <Link href={q.href} className="min-w-0 -mx-2 rounded-sm px-2 py-1 transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                  <span className="block truncate font-display text-ui font-semibold text-jh-ink">{q.q}</span>
                  <span className="block truncate text-sm text-jh-mute">{q.pageLabel} › {q.sectionLabel}{q.step === "basics" ? <>{" "}<Word k="artefacts.import.needed-to-score-a-posting" /></> : ""}</span>
                </Link>
                <ChevronRight className="h-4 w-4 text-jh-mute-2" strokeWidth={1.5} aria-hidden />
              </li>
            ))}
          </ol>
        )}
      </section>}
      {isProfile && <p className="text-sm text-jh-mute"><Word k="artefacts.import.bringing-your-cv-md-or-article" />{" "}<Link href={ARTEFACTS_IMPORT_HREF} className="link text-sm"><Word k="artefacts.import.import-it-under-artefacts" /></Link>.</p>}
    </div>
  );
}

const isSlotKind = (k: SourceKind) => CAREEROPS_FILES.some((f) => f.kind === k);
/** Every section.field a YAML source among these sets (a file that doesn't parse sets none). */
function yamlKeysOf(sources: { name: string; kind: SourceKind; text: string }[]): string[] {
  try { return yamlProposals(sources, null).map((p) => `${p.section}.${p.field}`); } catch { return []; }
}
