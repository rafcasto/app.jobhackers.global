"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Download, FileDown, PenLine } from "lucide-react";
import { Sheet, SheetFooter, useSheetFixed } from "@/components/tracker/Sheet";
import { paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { runMode } from "@/lib/modes/client";
import { parseCvEnvelope } from "@/lib/pdf/envelope";
import { cvFileStem, experienceOrderProblem, renderCvHtml, type CvPayload, type PageFormat } from "@/lib/pdf/cvHtml";
import { setReportPdfLine } from "@/lib/pipeline/evaluation";
import { applyEdits, buildStudioDoc, parseBaseCv, sourceHash } from "@/lib/pipeline/cvStudio";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { postingContext } from "./DraftSheet";
import { skillGapCheck, skillGapSummary } from "@/lib/pipeline/jdSkillGap";
import { checkCvFacts } from "@/lib/pdf/factGate";
import FactGate from "./FactGate";
import { fmtDate } from "../shared";
import { KitWord as Word } from "@/components/pipeline/Words";

type Phase = "idle" | "building" | "ready" | "rendering";

// "CV PDF" — career-ops' pdf mode as a sheet. The model tailors the CV into the render payload (modes/pdf.md's JSON
// Input Schema) inside a <<cv-json>> envelope; the payload is saved on the row and previewed here through the same
// template builder the server prints with; Download renders it to a PDF with headless Chromium and hands the file back.
// The CV Studio's edits, when they belong to the saved payload, are what prints. Nothing is stored server-side.
// `studioHref` (the kit page's Tailor CV): where the CV Studio is, when it is a tab beside this one.
export default function PdfSheet({ app, pipeline, onClose, autoStart = false, studioHref }: { app: Application; pipeline: Pipeline; onClose: () => void; autoStart?: boolean; studioHref?: string }) {
  const fixed = useSheetFixed();
  const [payload, setPayload] = useState<CvPayload | null>(() => parseSaved(app.cvPayload));
  const [format, setFormat] = useState<PageFormat>(app.cvPdfFormat ?? "a4");
  const [notes, setNotes] = useState(app.cvPdfNotes ?? "");
  const [phase, setPhase] = useState<Phase>(payload ? "ready" : "idle");
  const [streamed, setStreamed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [downloaded, setDownloaded] = useState(false);
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const hasMaster = !!workbook?.["master-cv"]?.cv?.trim();

  // The CV Studio's edits apply only to the payload they were made against (the saved text, by hash).
  const printed = useMemo<CvPayload | null>(() => {
    if (!payload) return null;
    const saved = app.cvPayload ?? "";
    const edits = app.cvStudioEdits;
    if (!edits || saved !== JSON.stringify(payload)) return payload;
    const hash = sourceHash(saved);
    if (edits.sourceHash !== hash) return payload;
    try { return applyEdits(payload, buildStudioDoc(payload, parseBaseCv(workbook?.["master-cv"]?.cv ?? ""), hash), edits); } catch { return payload; }
  }, [payload, app.cvPayload, app.cvStudioEdits, workbook]);
  const studioApplied = printed !== payload;

  // modes/pdf.md Step 4: the zero-LLM skill-gap check runs before anything is drafted, on the archived JD.
  const gaps = useMemo(() => (app.jd?.trim() && hasMaster ? skillGapCheck(app.jd, workbook?.["master-cv"]?.cv ?? "") : null), [app.jd, hasMaster, workbook]);

  // The preview is the exact document the server prints: same builder, same template, same @page rule.
  const preview = useMemo(() => {
    if (!printed) return null;
    try { const r = renderCvHtml(printed, { format }); return { html: r.html, problem: experienceOrderProblem(r.html), warnings: r.warnings }; }
    catch (e) { return { html: "", problem: e instanceof Error ? e.message : "The tailored CV could not be rendered.", warnings: [] as string[] }; }
  }, [printed, format]);

  // generate-pdf.mjs's fact gate and voice check on the exact HTML that prints: a block stops the download.
  const facts = useMemo(() => (preview?.html && hasMaster ? checkCvFacts(preview.html, workbook, { label: `${app.company} CV`, voice: { text: preview.html, mode: "pdf" }, allowAsk: app.factAllowAsk }) : null), [preview, hasMaster, workbook, app.company, app.factAllowAsk]);

  async function build() {
    if (!pipeline.user || !pipeline.uid || !hasMaster) return;
    setPhase("building"); setError(null); setWarnings([]); setStreamed(0); setDownloaded(false);
    try {
      const token = await pipeline.user.getIdToken();
      const ask = [
        `Build the render payload for my CV PDF for this posting.`,
        postingContext(app),
        app.factAllowAsk?.length ? `\nAsk-first cv.md entries approved for this application (--allow-ask): ${app.factAllowAsk.join(", ")}.` : "",
        gaps ? `\nThe zero-LLM skill-gap check (career-ops jd-skill-gap.mjs --summary, modes/pdf.md Step 4) already ran on the archived JD, and the member has seen it. "Already in Skills" is safe to lead with; "mentioned in resume prose" may enter the Skills section in the member's own words; a real gap is never claimed. A LOW CONFIDENCE block means nothing was classified — read the posting yourself for the required skills.\n\n${skillGapSummary(gaps)}` : "\nNo job description is archived on this row, so the skill-gap check could not run: read the posting context yourself for the required skills.",
        app.tailoredCv ? `\nThe tailored CV saved on this row — the source of the tailoring, convert it faithfully:\n\n${app.tailoredCv}` : "\nNo tailored CV is saved on this row — tailor from your CV.",
      ].join("\n");
      const raw = await runMode({ token, mode: "pdf", messages: [{ role: "user", content: ask }], context: workbook ?? {} }, (c) => setStreamed((n) => n + c.length));
      const env = parseCvEnvelope(raw);
      if (!env.ok) throw new Error(env.error);
      const nextFormat = env.format ?? format;
      const nextNotes = env.after.replace(/^Notes:\s*/i, "").trim();
      // Validate before saving: a payload the builder refuses never lands on the row.
      renderCvHtml(env.payload, { format: nextFormat });
      setPayload(env.payload); setFormat(nextFormat); setNotes(nextNotes); setWarnings(env.warnings);
      await patchDoc(paths.application(pipeline.uid, app.id), { cvPayload: JSON.stringify(env.payload), cvPdfFormat: nextFormat, cvPdfNotes: nextNotes });
      setPhase("ready");
    } catch (e) { setError(e instanceof Error ? e.message : "The tailored CV didn't come through."); setPhase(payload ? "ready" : "idle"); }
  }

  // career-ops' auto-pipeline, Step 3: opened right after an evaluation was saved, the payload builds by itself, once.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoStart || autoRan.current || phase !== "idle" || !hasMaster || !pipeline.user) return;
    autoRan.current = true;
    void build();
  });

  async function download() {
    if (!pipeline.user || !pipeline.uid || !printed) return;
    setPhase("rendering"); setError(null);
    try {
      const token = await pipeline.user.getIdToken();
      const fileName = cvFileStem(printed.candidate?.name ?? workbook?.contact?.name ?? "", app.company, pipeline.today);
      const res = await fetch("/api/pdf", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ payload: printed, format, fileName }) });
      if (!res.ok) throw new Error((await res.text()) || `The renderer answered ${res.status}.`);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${fileName}.pdf`; a.click();
      URL.revokeObjectURL(a.href);
      // The report's header points at the file, as career-ops' does.
      const patch: Partial<Application> = { cvPdfAt: pipeline.today };
      if (app.report) patch.report = setReportPdfLine(app.report, `${fileName}.pdf — downloaded ${pipeline.today}`);
      await patchDoc(paths.application(pipeline.uid, app.id), patch);
      setDownloaded(true);
    } catch (e) { setError(e instanceof Error ? e.message : "The PDF didn't render."); }
    finally { setPhase("ready"); }
  }

  const busy = phase === "building" || phase === "rendering";
  const canDownload = !!printed && !!preview && !preview.problem && !busy && facts?.verdict !== "block";
  const footer = payload
    ? <SheetFooter primary={{ label: phase === "rendering" ? <Word k="kit.pdf.rendering" /> : <Word k="kit.pdf.download-pdf" />, onClick: download, disabled: !canDownload, busy: phase === "rendering", busyLabel: <Word k="kit.pdf.rendering" /> }} secondary={{ label: phase === "building" ? <Word k="kit.pdf.tailoring" /> : <Word k="kit.pdf.build-again" />, onClick: build, disabled: busy || !hasMaster }} />
    : <SheetFooter primary={{ label: phase === "building" ? <Word k="kit.pdf.tailoring" /> : <Word k="kit.pdf.build-the-pdf" />, onClick: build, disabled: busy || !hasMaster, busy: phase === "building", busyLabel: <Word k="kit.pdf.tailoring" /> }} secondary={fixed ? undefined : { label: <Word k="kit.pdf.cancel" />, onClick: onClose }} />;

  return (
    <Sheet title={<Word k="kit.pdf.cv-pdf" v={{ company: app.company }} />} eyebrow={`Pipeline · ${app.role}`} size="lg" dock="right" onClose={onClose} dirty={busy} footer={footer}
      description={<Word k="kit.pdf.your-cv-tailored-to-this-posting" />}>
      <div className="space-y-5">
        {!hasMaster && <p className="fact"><Word k="kit.pdf.fill-in" />{" "}<span className="font-semibold text-jh-ink"><Word k="kit.pdf.artefacts-cv" /></span>{" "}<Word k="kit.pdf.first-the-pdf-can-only-carry" /></p>}
        {!app.tailoredCv && hasMaster && <p className="text-sm text-jh-mute"><Word k="kit.pdf.no-tailored-cv-on-this-row" />{" "}<span className="font-semibold text-jh-ink"><Word k="kit.pdf.tailored-cv" /></span>{" "}<Word k="kit.pdf.first-if-you-want-to-review" /></p>}
        <div className="flex flex-wrap items-center gap-3">
          <label className="label mb-0" htmlFor="pdf-format"><Word k="kit.pdf.paper" /></label>
          <select id="pdf-format" className="field h-9 w-auto py-0" value={format} onChange={(e) => setFormat(e.target.value as PageFormat)} disabled={busy}>
            <option value="a4">A4</option>
            <option value="letter"><Word k="kit.pdf.us-letter" /></option>
          </select>
          {payload && !busy && <Link href={studioHref ?? `/pipeline/${encodeURIComponent(app.id)}/cv-studio`} className="btn-secondary btn-sm"><PenLine className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}<Word k="kit.pdf.cv-studio" /></Link>}
          {app.cvPdfAt && <span className="text-sm text-jh-mute"><Word k="kit.pdf.last-downloaded" v={{ date: fmtDate(app.cvPdfAt) }} /></span>}
          {downloaded && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="kit.pdf.downloaded" /></p>}
        </div>
        {hasMaster && <SkillGapPanel check={gaps} />}
        {studioApplied && <p className="text-sm text-jh-mute"><Word k="kit.pdf.your-cv-studio-edits-are-applied" /></p>}
        {phase === "building" && <p className="flex items-center gap-2 text-sm text-jh-mute"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden />{" "}<Word k="kit.pdf.tailoring-your-cv" />{" "}{streamed > 0 && <span className="font-mono text-xs">{Math.round(streamed / 1000)}k</span>}</p>}
        {preview?.problem && <p role="alert" className="text-sm text-jh-red"><span className="font-display font-semibold"><Word k="kit.pdf.wont-render" /></span> {preview.problem}</p>}
        {(warnings.length > 0 || (preview?.warnings.length ?? 0) > 0) && <ul className="text-xs text-jh-mute list-disc pl-4">{[...warnings, ...(preview?.warnings ?? [])].map((w, i) => <li key={i}>{w}</li>)}</ul>}
        {notes && <section className="space-y-1"><p className="label"><Word k="kit.pdf.notes-from-the-tailoring" /></p><p className="fact whitespace-pre-wrap text-sm">{notes}</p></section>}
        {facts && phase !== "building" && <FactGate result={facts} workbook={workbook} uid={pipeline.uid} app={app} />}
        {preview?.html ? (
          <div className="rounded-sm border border-jh-line bg-jh-mist/40 p-2">
            <iframe title="CV preview" srcDoc={preview.html} sandbox="" className="h-[70vh] w-full rounded-sm bg-white" />
          </div>
        ) : phase !== "building" && (
          <div className="mx-auto max-w-md py-6 text-center">
            <FileDown className="mx-auto h-6 w-6 text-jh-mute" strokeWidth={1.5} aria-hidden />
            <p className="mt-2 font-display font-semibold text-jh-ink"><Word k="kit.pdf.no-pdf-built-yet" /></p>
            <p className="mt-1 text-sm text-jh-mute"><Word k="kit.pdf.the-model-tailors-your-cv-you" /></p>
          </div>
        )}
        {printed && !busy && <p className="text-xs text-jh-mute flex items-center gap-1"><Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />{" "}<Word k="kit.pdf.downloads-as" />{" "}<span className="font-mono">{cvFileStem(printed.candidate?.name ?? "", app.company, pipeline.today)}.pdf</span>. Nothing is submitted or sent from JobHackers.</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}

function parseSaved(text: string | undefined): CvPayload | null {
  if (!text) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? (v as CvPayload) : null; } catch { return null; }
}

const GAP_REASON: Record<string, string> = {
  "empty-jd": "the saved job description is empty — check it was saved correctly",
  "no-requirements-section": "no requirements section was recognized in the job description",
  "no-skill-candidates": "a requirements section was found, but no skill names came out of it (the check only picks up capitalized names)",
};

/** modes/pdf.md Step 4, shown to the member before the CV is drafted: gaps named, never papered over. */
function SkillGapPanel({ check }: { check: ReturnType<typeof skillGapCheck> | null }) {
  if (!check) return <p className="text-sm text-jh-mute"><Word k="kit.pdf.no-job-description-is-saved-on" /></p>;
  const row = (label: string, items: string[], tone: string) => (
    <div className="grid gap-1 sm:grid-cols-[11rem_minmax(0,1fr)]"><dt className="text-jh-mute">{label}</dt><dd className={tone}>{items.length ? items.join(", ") : "—"}</dd></div>
  );
  return (
    <section className="space-y-2 rounded-sm border border-jh-line p-3" aria-label="Skill-gap check">
      <p className="section-label">Skill-gap check — {check.jdSkills.length} requirement{check.jdSkills.length === 1 ? "" : "s"}{" "}<Word k="kit.pdf.read-from-the-posting" /></p>
      {check.lowConfidence ? (
        <p className="text-sm text-jh-body"><span className="font-semibold text-jh-ink"><Word k="kit.pdf.inconclusive" /></span> {GAP_REASON[check.lowConfidence.reason] ?? check.lowConfidence.message}<Word k="kit.pdf.empty-results-here-dont-mean-no" /></p>
      ) : (
        <dl className="space-y-1 text-sm">
          {row("Already in your Skills", check.existing, "text-jh-ink")}
          {row("Shown in your experience", check.supportedByResume, "text-jh-ink")}
          {row("Not in your CV", check.gap, check.gap.length ? "font-semibold text-jh-red" : "text-jh-ink")}
        </dl>
      )}
      {!check.lowConfidence && check.gap.length > 0 && <p className="text-xs text-jh-mute">The PDF won&rsquo;t claim these. Decide whether to apply anyway, cover them in the letter or interview, or skip the role.</p>}
      {check.noSkillsSection && !check.lowConfidence && <p className="text-xs text-jh-mute"><Word k="kit.pdf.no-skills-heading-found-in-your" /></p>}
      {check.partialCoverage && <p className="text-xs text-jh-mute"><Word k="kit.pdf.not-every-requirement-was-read" v={{ list: check.partialCoverage.unreadLines.slice(0, 3).map((l) => `“${l}”`).join(", ") }} />{check.partialCoverage.unreadLines.length > 3 ? "…" : ""}</p>}
      <p className="text-xs text-jh-mute">Matched by name, no AI. Things like &ldquo;k8s&rdquo; and &ldquo;Kubernetes&rdquo; count as the same.</p>
    </section>
  );
}
