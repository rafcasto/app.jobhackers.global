"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Eye, EyeOff, Pencil, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Workbook } from "@/lib/pipeline/types";
import { appHref } from "@/lib/pipeline/routes";
import { renderCvHtml, type CvPayload } from "@/lib/pdf/cvHtml";
import { applyEdits, bulletShown, buildStudioDoc, editsFor, hiddenSet, parseBaseCv, sourceHash, studioCoverage, type StudioBullet, type StudioDoc, type StudioEdits } from "@/lib/pipeline/cvStudio";
import { extractKeywords } from "@/lib/pipeline/keywords";
import { CoverageMeter, RewritePanel } from "./CvStudioParts";
import { EmptyState, SectionHeading } from "./shared";
import { ToolsWord as Word } from "@/components/pipeline/Words";

const STUDIO_INTRO = "Every bullet of the tailored CV beside the cv.md bullet it was rewritten from. Keep the tailored wording, go back to the original, or write your own. The preview is the PDF.";
const CHANGE_LABEL = { same: "as in cv.md", edited: "rewritten", new: "no matching bullet in cv.md" } as const;

// career-ops' CV Studio, on the application's tailored CV (the PDF payload): every bullet beside the cv.md bullet it was
// rewritten from; use the tailored wording, the original or your own; hide it, show it, add back what the tailor dropped;
// the one-page preset and the conservative tone; the job-keyword coverage meter and an AI rewrite per bullet. The preview is the exact document the PDF prints. Saved on the row and
// bound to this tailored CV — a regenerated CV starts clean.
// `embedded` (the kit page's Tailor CV): the Studio as a tab's panel — no page header, the bullets and the preview one
// at a time (the column is half a page wide), and CV PDF is the tab beside it.
export default function CvStudioView({ id, embedded }: { id: string; embedded?: { pdfHref: string } }) {
  const p = usePipeline();
  const app = p.applications.find((a) => a.id === id) ?? null;
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const payloadText = app?.cvPayload ?? "";
  // No manual memoization: the React Compiler memoizes these.
  const payload = parsePayload(payloadText);
  const hash = sourceHash(payloadText);
  const base = parseBaseCv(workbook?.["master-cv"]?.cv ?? "");
  const doc = payload ? buildStudioDoc(payload, base, hash) : null;
  const saved = (app?.cvStudioEdits ?? null) as StudioEdits | null;
  const [draft, setDraft] = useState<StudioEdits | null>(null);
  const edits = draft && draft.sourceHash === hash ? draft : editsFor(saved, hash);
  const regenerated = !!saved && saved.sourceHash !== hash;
  const hidden = doc ? hiddenSet(doc, edits) : new Set<string>();
  const preview = payload && doc ? previewHtml(payload, doc, edits, app?.cvPdfFormat ?? "a4") : null;
  const keywords = extractKeywords(app?.report ?? "");
  const coverage = payload && doc ? studioCoverage(keywords, payload, doc, edits) : null;
  const [rewriting, setRewriting] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<"bullets" | "preview">("bullets");
  const pdfHref = embedded?.pdfHref ?? (app ? appHref(app.id, "kit", "cv-pdf") : "");
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(editsFor(saved, hash));

  const update = (fn: (e: StudioEdits) => StudioEdits) => { setDraft(fn(JSON.parse(JSON.stringify(edits)))); setSavedAt(false); };
  const toggleHidden = (bid: string) => update((e) => {
    const isHidden = hidden.has(bid);
    e.hidden = e.hidden.filter((x) => x !== bid); e.shown = e.shown.filter((x) => x !== bid);
    (isHidden ? e.shown : e.hidden).push(bid);
    return e;
  });
  const use = (b: StudioBullet, kind: "tailored" | "base") => update((e) => { e.use[b.id] = { kind }; return e; });

  async function save() {
    if (!p.uid || !app) return;
    setBusy(true); setError(null);
    try { await patchDoc(paths.application(p.uid, app.id), { cvStudioEdits: edits }); setDraft(null); setSavedAt(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Saving failed."); }
    finally { setBusy(false); }
  }

  if (p.loading) return <p className="text-jh-mute animate-pulse"><Word k="tools.studio.loading-the-cv-studio" /></p>;
  if (!app) return <div className="card p-6"><EmptyState title={<Word k="tools.studio.this-application-isnt-on-your-tracker" />} body={<Word k="tools.studio.it-may-have-been-deleted-or" />} action={<Link href="/pipeline" className="btn-secondary btn-sm"><Word k="tools.studio.back-to-pipeline" /></Link>} /></div>;
  if (!payload || !doc) return <div className="card p-6"><EmptyState title={<Word k="tools.studio.no-tailored-cv-yet" />} body={<Word k="tools.studio.build-the-cv-pdf-first-the" />} action={<Link href={pdfHref} className="btn-secondary btn-sm"><Word k="tools.studio.open-cv-pdf" /></Link>} /></div>;

  return (
    <div className={embedded ? "card space-y-6 px-5 py-6 sm:px-8" : "space-y-6"}>
      {embedded ? (
        <header className="border-b border-jh-line pb-5">
          <h2 className="text-xl leading-tight md:text-2xl"><Word k="tools.studio.cv-studio" v={{ company: app.company }} /></h2>
          <p className="mt-2 max-w-prose text-sm leading-relaxed text-jh-mute">{STUDIO_INTRO}</p>
        </header>
      ) : (
        <PageHeader eyebrow={`${app.company} — ${app.role}`} title={<Word k="tools.studio.cv-studio-2" />} intro={STUDIO_INTRO}
          actions={<Link href={pdfHref} className="quiet"><Word k="tools.studio.cv-pdf" /></Link>} />
      )}

      {regenerated && <p className="fact"><Word k="tools.studio.this-cv-was-regenerated-since-your" /></p>}
      {!base.entries.length && <p className="fact"><Word k="tools.studio.no-experience-found-in-cv-md" /></p>}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Presets">
        {(["full", "one-page"] as const).map((l) => <button key={l} type="button" aria-pressed={edits.preset.length === l} onClick={() => update((e) => { e.preset.length = l; return e; })} className={edits.preset.length === l ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{l === "full" ? <Word k="tools.studio.full-length" /> : <Word k="tools.studio.one-page" />}</button>)}
        <span className="mx-1 text-jh-mute-2">·</span>
        {(["tailored", "conservative"] as const).map((t) => <button key={t} type="button" aria-pressed={edits.preset.tone === t} onClick={() => update((e) => { e.preset.tone = t; return e; })} className={edits.preset.tone === t ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>{t === "tailored" ? <Word k="tools.studio.tailored" /> : <Word k="tools.studio.conservative" />}</button>)}
        <span className="flex-1" />
        <button type="button" onClick={() => update(() => editsFor(null, hash))} className="quiet text-sm"><RotateCcw className="inline h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="tools.studio.reset" /></button>
        <button type="button" onClick={save} disabled={!dirty || busy} className="btn-primary btn-sm">{busy ? <Word k="tools.studio.saving" /> : <Word k="tools.studio.save" />}</button>
        {savedAt && !dirty && <span className="flex items-center gap-1 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="tools.studio.saved-the-cv-pdf-uses-it" /></span>}
      </div>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}

      {coverage && <CoverageMeter coverage={coverage} />}

      {embedded && (
        <div className="flex gap-2" role="group" aria-label="View">
          {(["bullets", "preview"] as const).map((v) => <button key={v} type="button" aria-pressed={pane === v} onClick={() => setPane(v)} className={pane === v ? "fl-btn-primary" : "fl-btn"}>{v === "bullets" ? <Word k="tools.studio.bullets" /> : <Word k="tools.studio.preview" />}</button>)}
        </div>
      )}

      <div className={embedded ? "" : "grid gap-6 lg:grid-cols-2"}>
        <div className={`space-y-6 ${embedded && pane !== "bullets" ? "hidden" : ""}`}>
          {doc.sections.map((s) => (
            <section key={s.id} className="space-y-3" aria-label={s.title}>
              <SectionHeading>{s.title}</SectionHeading>
              {s.items.map((item) => (
                <div key={item.id} className={`card space-y-2 p-4 ${hidden.has(item.id) ? "opacity-50" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-ui font-semibold text-jh-ink">{item.label}</p>
                    {s.id === "projects" && <button type="button" onClick={() => toggleHidden(item.id)} className="icon-btn" aria-label={`${hidden.has(item.id) ? "Show" : "Hide"} ${item.label}`}>{hidden.has(item.id) ? <Eye className="h-4 w-4" strokeWidth={1.5} /> : <EyeOff className="h-4 w-4" strokeWidth={1.5} />}</button>}
                  </div>
                  <ol className="space-y-2">
                    {item.bullets.map((b) => {
                      const shown = bulletShown(b, edits);
                      const off = hidden.has(b.id);
                      return (
                        <li key={b.id} className={`rounded-sm border border-jh-line p-2 text-sm ${off ? "opacity-50" : ""}`}>
                          {editing === b.id ? (
                            <div className="space-y-2">
                              <textarea className="field" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit bullet" />
                              <div className="flex gap-2"><button type="button" className="btn-primary btn-sm" onClick={() => { update((e) => { e.use[b.id] = { kind: "custom", text: text.trim() }; return e; }); setEditing(null); }} disabled={!text.trim()}><Word k="tools.studio.use-this" /></button><button type="button" className="quiet text-sm" onClick={() => setEditing(null)}><Word k="tools.studio.cancel" /></button></div>
                            </div>
                          ) : <p className="text-jh-body">{shown.text}</p>}
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-jh-mute">
                            <span className={b.change === "new" ? "text-jh-red" : ""}>{shown.source === "custom" ? <Word k="tools.studio.your-wording" /> : shown.source === "base" ? <Word k="tools.studio.original-from-cv-md" /> : CHANGE_LABEL[b.change]}</span>
                            {b.change === "new" && shown.source === "tailored" && <span>— make sure it is true before you send it</span>}
                            <span className="flex-1" />
                            {b.base !== null && b.change === "edited" && (shown.source === "base" ? <button type="button" className="quiet text-xs" onClick={() => use(b, "tailored")}><Word k="tools.studio.use-tailored" /></button> : <button type="button" className="quiet text-xs" onClick={() => use(b, "base")}><Undo2 className="inline h-3 w-3" aria-hidden />{" "}<Word k="tools.studio.use-original" /></button>)}
                            <button type="button" className="quiet text-xs" onClick={() => { setEditing(b.id); setText(shown.text); }}><Pencil className="inline h-3 w-3" aria-hidden />{" "}<Word k="tools.studio.edit" /></button>
                            <button type="button" className="quiet text-xs" aria-expanded={rewriting === b.id} onClick={() => setRewriting(rewriting === b.id ? null : b.id)}><Sparkles className="inline h-3 w-3" aria-hidden />{" "}<Word k="tools.studio.rewrite-with-ai" /></button>
                            {s.id !== "summary" && <button type="button" className="quiet text-xs" onClick={() => toggleHidden(b.id)}>{off ? <Word k="tools.studio.show" /> : <Word k="tools.studio.hide" />}</button>}
                          </div>
                          {rewriting === b.id && <RewritePanel bullet={b} current={shown.text} keywords={keywords} user={p.user ?? null} workbook={workbook} onUse={(t) => { update((e) => { e.use[b.id] = { kind: "custom", text: t }; return e; }); setRewriting(null); }} />}
                          {b.base !== null && b.change === "edited" && shown.source !== "base" && <details className="mt-1 text-xs text-jh-mute"><summary className="cursor-pointer"><Word k="tools.studio.rewritten-from" /></summary><p className="mt-1">{b.base}</p></details>}
                        </li>
                      );
                    })}
                  </ol>
                  {item.restorable.length > 0 && (
                    <details className="text-xs text-jh-mute">
                      <summary className="cursor-pointer"><Word k="tools.studio.dropped-by-the-tailor" v={{ count: String(item.restorable.length) }} /></summary>
                      <ul className="mt-2 space-y-1">{item.restorable.map((r, i) => {
                        const on = (edits.restored[item.id] ?? []).includes(i);
                        return <li key={i} className="flex items-start justify-between gap-2"><span className="text-jh-body">{r}</span><button type="button" className="quiet text-xs" onClick={() => update((e) => { const cur = e.restored[item.id] ?? []; e.restored[item.id] = on ? cur.filter((x) => x !== i) : [...cur, i]; return e; })}>{on ? <Word k="tools.studio.remove-the-added-back-bullet" /> : <Word k="tools.studio.add-back" />}</button></li>;
                      })}</ul>
                    </details>
                  )}
                </div>
              ))}
            </section>
          ))}
        </div>
        <div className={embedded ? (pane === "preview" ? "" : "hidden") : "lg:sticky lg:top-6 lg:self-start"}>
          {!embedded && <p className="section-label mb-2"><Word k="tools.studio.preview" /></p>}
          {preview && <iframe title="CV preview" srcDoc={preview} className="h-[80vh] w-full rounded-sm border border-jh-line bg-white" sandbox="" />}
        </div>
      </div>
    </div>
  );
}

function parsePayload(text: string): CvPayload | null {
  try { return text ? (JSON.parse(text) as CvPayload) : null; } catch { return null; }
}
function previewHtml(payload: CvPayload, doc: StudioDoc, edits: StudioEdits, format: "a4" | "letter"): string {
  try { return renderCvHtml(applyEdits(payload, doc, edits), { format }).html; } catch (e) { return `<p>${e instanceof Error ? e.message : "The CV could not be rendered."}</p>`; }
}
