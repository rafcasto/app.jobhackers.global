"use client";

import { recordSourceChanges } from "@/lib/pipeline/recordSourceChanges";
import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertTriangle, ArrowRight, Check, FileText, Lock, RotateCcw, Upload } from "lucide-react";
import { mergeDoc, paths, replaceDoc } from "@/lib/firestore/db";
import { runMode } from "@/lib/modes/client";
import { ingestPrompt, TEXT_SRC } from "@/lib/pipeline/careerops/cv/ingest-prompt.mjs";
import { CV_UPLOAD_ACCEPT, MAX_CV_SOURCE_CHARS, cvUploadError } from "@/lib/pipeline/careerops/cv/upload.mjs";
import { cvReadiness } from "@/lib/pipeline/careerops/cv/readiness.mjs";
import { cvStreamErrorMessage, parseCvStream, type CvSeed } from "@/lib/pipeline/careerops/cv/quality";
import { cvLocation, locationFillFromCv } from "@/lib/compass/location";
import type { Workbook } from "@/lib/pipeline/types";
import { Word } from "@/components/intake/Word";

type Phase = "input" | "parsing" | "review" | "saving" | "error";
type User = { getIdToken: () => Promise<string> };

// career-ops' web CV upload (components/cv/cv-ingest.tsx, editor variant; the ingest prompt, upload limits, readiness
// check and stream parser vendored verbatim): paste a CV or choose a PDF, TeX, Word, Markdown or text file → the text is
// read (PDF and Word on the server, nothing kept) → upstream's own prompt converts it to cv.md → you review the
// Markdown beside its preview, edit it, and Update cv.md. Markdown and text skip the model, as upstream. The previous CV
// is backed up first. Propose, then confirm: nothing is written until you save, and a CV changed elsewhere meanwhile
// is never overwritten silently.
export default function CvIngest({ uid, user, current, workbook, onDone }: { uid: string; user: User; current: string; workbook: Workbook | null; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>("input");
  const [paste, setPaste] = useState("");
  const [over, setOver] = useState(false);
  const [trace, setTrace] = useState("");
  const [md, setMd] = useState("");
  const [err, setErr] = useState("");
  const [saveErr, setSaveErr] = useState("");
  const [base, setBase] = useState<string | null>(null); // the CV as it was when the review opened
  const [seed, setSeed] = useState<CvSeed | null>(null);
  const [fillLocation, setFillLocation] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const run = useRef(0);

  const fail = (message: string) => { setErr(message); setPhase("error"); };
  const review = (markdown: string, read: CvSeed | null = null) => { setMd(markdown); setSeed(read); setFillLocation(true); setBase(current); setSaveErr(""); setPhase("review"); };

  async function convert(text: string) {
    if (text.length > MAX_CV_SOURCE_CHARS) return fail("That CV contains too much text. Upload a shorter CV.");
    const mine = ++run.current;
    setPhase("parsing"); setTrace("Reading your CV…"); setErr(""); setMd("");
    let buf = "";
    try {
      const token = await user.getIdToken();
      // No context: the saved CV and profile stay out, so only the source is converted.
      const out = await runMode({ token, mode: "tool", messages: [{ role: "user", content: ingestPrompt(TEXT_SRC(text)) }], context: {}, options: { toolId: "cv-ingest" } }, (c) => {
        if (mine !== run.current) return;
        buf += c;
        const parsed = parseCvStream(buf);
        if (parsed.trace) setTrace(parsed.trace.split("\n").filter(Boolean).slice(-1)[0] || "Reading your CV…");
        if (parsed.markdown) setMd(parsed.markdown);
      });
      if (mine !== run.current) return;
      const final = parseCvStream(out);
      if (final.error) return fail(cvStreamErrorMessage(final.error));
      if (!out.includes("<<cv:end>>") || !final.markdown.trim()) return fail("Couldn't finish reading the CV. Try again or paste the text instead.");
      review(final.markdown, final.seed);
    } catch (e) {
      if (mine === run.current) fail(e instanceof Error ? e.message : "stream error");
    }
  }

  function ingestText(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return fail("That looks empty — paste your CV instead.");
    void convert(trimmed);
  }

  async function ingestFile(file: File) {
    const error = cvUploadError(file);
    if (error) return fail(error);
    // .md/.txt/.markdown fast path — plain text, no model, instant.
    if (/\.(md|markdown|txt)$/i.test(file.name)) {
      const text = await file.text().catch(() => null);
      if (text === null) return fail("Couldn't read that file — paste your CV instead.");
      if (!text.trim()) return fail("That file looks empty — paste your CV instead.");
      return review(text.trim());
    }
    // TeX is read as text here; PDF and Word go to the server for their text, never compiled, never kept.
    if (/\.tex$/i.test(file.name)) {
      const text = await file.text().catch(() => "");
      if (!text.trim() || text.includes("\0")) return fail("That file contains no readable CV text.");
      return void convert(text);
    }
    setPhase("parsing"); setTrace("Reading the file…"); setErr("");
    try {
      const token = await user.getIdToken();
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/intake/extract", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
      if (!res.ok) return fail((await res.text()) || `Couldn't read your CV (error ${res.status}) — paste the text instead.`);
      const { text } = (await res.json()) as { text: string };
      if (!text?.trim()) return fail("That file contains no readable CV text.");
      void convert(text);
    } catch (e) { fail(e instanceof Error ? e.message : "Couldn't read that CV file."); }
  }

  async function save() {
    if (!md.trim()) { setSaveErr("Your CV looks empty — paste it again."); return; }
    if (base !== null && current !== base) { setSaveErr("cv.md changed somewhere else. Load the current file, then save again if you still want to replace it."); return; }
    setPhase("saving"); setSaveErr("");
    try {
      if (current.trim()) await replaceDoc(paths.cvBackup(uid), { cv: current, at: new Date().toISOString() });
      // The CV's location fills the location fields still empty — only when the member left the box ticked.
      const fill = fillLocation ? locationFillFromCv(workbook, cvLocation(seed, md)) : {};
      await mergeDoc(paths.workbook(uid), { "master-cv": { cv: md }, ...fill });
      void recordSourceChanges(uid, ["master-cv", ...Object.keys(fill)]);
      onDone();
    } catch {
      setSaveErr("Couldn't save your CV — check your connection and try again.");
      setPhase("review");
    }
  }

  function startOver() { run.current += 1; setMd(""); setSaveErr(""); setErr(""); setBase(null); setPhase("input"); }

  if (phase === "input" || phase === "error") {
    return (
      <div className="space-y-3">
        <div className={`rounded-sm border border-dashed p-4 transition-colors focus-within:border-jh-red focus-within:ring-2 focus-within:ring-jh-red/15 ${over ? "border-jh-ink bg-jh-mist" : "border-jh-line"}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) void ingestFile(f); }}>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && paste.trim()) ingestText(paste); }}
            aria-label="Paste your CV"
            placeholder="Paste your CV here — or drop a PDF, TeX or Markdown file below. We'll convert it to cv.md."
            className="h-28 w-full resize-none bg-transparent text-sm leading-relaxed text-jh-body outline-none placeholder:text-jh-mute" />
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-jh-line pt-3">
            <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary btn-sm"><Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{" "}<Word k="artefacts.upload.choose-file" /></button>
            <input ref={fileRef} aria-label="Upload CV file" type="file" accept={CV_UPLOAD_ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void ingestFile(f); }} />
            <span className="inline-flex items-center gap-1 text-xs text-jh-mute"><Lock className="h-3 w-3" strokeWidth={1.5} aria-hidden /> PDF, TeX, Word, Markdown or text · up to 10 MB · the file is not kept</span>
            <button type="button" disabled={!paste.trim()} onClick={() => ingestText(paste)} className="btn-primary btn-sm ml-auto"><Word k="artefacts.upload.read-my-cv" />{" "}<ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
          </div>
        </div>
        {phase === "error" && <p role="alert" className="flex items-center gap-1.5 text-sm text-jh-red"><AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden /> {err}</p>}
      </div>
    );
  }

  if (phase === "parsing") {
    return (
      <div className="rounded-sm border border-jh-line p-4" role="status">
        <p className="animate-pulse text-jh-ink">{trace || <Word k="artefacts.upload.reading-your-cv" />}</p>
        <p className="mt-2 text-xs text-jh-mute"><Word k="artefacts.upload.converting-your-cv" /></p>
        {md && <div className="mt-3 max-h-40 overflow-hidden rounded-sm border border-jh-line p-3 font-mono text-xs text-jh-mute">{md.slice(0, 400)}…</div>}
      </div>
    );
  }

  const readiness = md ? (cvReadiness(md) as { scoreable: boolean; hint?: string }) : null;
  const conflict = base !== null && current !== base;
  const place = md ? cvLocation(seed, md) : "";
  const fill = locationFillFromCv(workbook, place);
  const fills = [fill.contact && "Candidate location", fill.location && "Targets locations"].filter(Boolean).join(" and ");
  return (
    <div className="rounded-sm border border-jh-line p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FileText className="h-4 w-4 text-jh-ink" strokeWidth={1.5} aria-hidden />
        <h3 className="font-display text-lg text-jh-ink"><Word k="artefacts.upload.heres-your-cv-review-and-save" /></h3>
        {readiness && (
          <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${readiness.scoreable ? "bg-jh-mist text-rb-green-dark" : "bg-jh-mist text-jh-red"}`}>
            {readiness.scoreable ? <Check className="h-3 w-3" strokeWidth={2} aria-hidden /> : <AlertTriangle className="h-3 w-3" strokeWidth={1.5} aria-hidden />}
            {readiness.scoreable ? <Word k="artefacts.upload.ready-to-match" /> : <Word k="artefacts.upload.a-bit-thin" />}
          </span>
        )}
      </div>
      {readiness?.hint && <p className="mb-2 text-xs text-jh-red">{readiness.hint}</p>}
      {saveErr && (
        <div className="mb-2 space-y-2">
          <p role="alert" className="flex items-center gap-1.5 text-xs text-jh-red"><AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden /> {saveErr}</p>
          {conflict && <button type="button" onClick={() => { setBase(current); setSaveErr(""); }} className="btn-secondary btn-sm"><Word k="artefacts.upload.use-the-cv-file-as-it" /></button>}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <textarea aria-label="Imported CV Markdown" value={md} disabled={phase === "saving"} onChange={(e) => setMd(e.target.value)}
          className="field h-72 resize-none font-mono text-xs leading-relaxed" />
        <div className="prose prose-sm h-72 max-w-none overflow-y-auto rounded-sm border border-jh-line p-3 text-jh-body prose-headings:font-display prose-headings:text-jh-ink">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ img: () => null }}>{md}</ReactMarkdown>
        </div>
      </div>
      {fills && (
        <label className="mt-3 flex items-center gap-2 text-sm text-jh-body">
          <input type="checkbox" checked={fillLocation} disabled={phase === "saving"} onChange={(e) => setFillLocation(e.target.checked)} />
          <Word k="artefacts.upload.also-set-your-to" v={{ fills }} />{" "}<span className="text-jh-ink">{place}</span> — {fill.contact && fill.location ? <Word k="artefacts.upload.both-are" /> : <Word k="artefacts.upload.it-is" />}{" "}<Word k="artefacts.upload.empty-now" />
        </label>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={phase === "saving"} className="btn-primary btn-sm"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {phase === "saving" ? <Word k="artefacts.upload.saving" /> : <Word k="artefacts.upload.update-cv-md" />}</button>
        <button type="button" disabled={phase === "saving"} onClick={startOver} className="quiet inline-flex items-center gap-1.5 text-sm"><RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{" "}<Word k="artefacts.upload.start-over" /></button>
        <span className="ml-auto inline-flex items-center gap-1 text-xs text-jh-mute"><Lock className="h-3 w-3" strokeWidth={1.5} aria-hidden /> Save updates cv.md and backs up the previous version</span>
      </div>
    </div>
  );
}
