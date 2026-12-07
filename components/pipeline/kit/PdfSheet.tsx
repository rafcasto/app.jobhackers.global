"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, FileDown } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { paths, patchDoc, useLiveDoc } from "@/lib/firestore/db";
import { runMode } from "@/lib/modes/client";
import { parseCvEnvelope } from "@/lib/pdf/envelope";
import { cvFileStem, experienceOrderProblem, renderCvHtml, type CvPayload, type PageFormat } from "@/lib/pdf/cvHtml";
import { setReportPdfLine } from "@/lib/pipeline/evaluation";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { postingContext } from "./DraftSheet";
import { fmtDate } from "../shared";

type Phase = "idle" | "building" | "ready" | "rendering";

// "CV PDF" — career-ops' pdf mode as a sheet. The model tailors the CV into the render payload (modes/pdf.md's JSON
// Input Schema) inside a <<cv-json>> envelope; the payload is saved on the row and previewed here through the same
// template builder the server prints with; Download renders it to a PDF with headless Chromium and hands the file back.
// Nothing is stored server-side: the payload on the row is what regenerates the PDF.
export default function PdfSheet({ app, pipeline, onClose, autoStart = false }: { app: Application; pipeline: Pipeline; onClose: () => void; autoStart?: boolean }) {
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

  // The preview is the exact document the server prints: same builder, same template, same @page rule.
  const preview = useMemo(() => {
    if (!payload) return null;
    try { const r = renderCvHtml(payload, { format }); return { html: r.html, problem: experienceOrderProblem(r.html), warnings: r.warnings }; }
    catch (e) { return { html: "", problem: e instanceof Error ? e.message : "The payload could not be rendered.", warnings: [] as string[] }; }
  }, [payload, format]);

  async function build() {
    if (!pipeline.user || !pipeline.uid || !hasMaster) return;
    setPhase("building"); setError(null); setWarnings([]); setStreamed(0); setDownloaded(false);
    try {
      const token = await pipeline.user.getIdToken();
      const ask = [
        `Build the render payload for my CV PDF for this posting.`,
        postingContext(app),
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
    } catch (e) { setError(e instanceof Error ? e.message : "The payload didn't come through."); setPhase(payload ? "ready" : "idle"); }
  }

  // career-ops' auto-pipeline, Step 3: opened right after an evaluation was saved, the payload builds by itself, once.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoStart || autoRan.current || phase !== "idle" || !hasMaster || !pipeline.user) return;
    autoRan.current = true;
    void build();
  });

  async function download() {
    if (!pipeline.user || !pipeline.uid || !payload) return;
    setPhase("rendering"); setError(null);
    try {
      const token = await pipeline.user.getIdToken();
      const fileName = cvFileStem(payload.candidate?.name ?? workbook?.contact?.name ?? "", app.company, pipeline.today);
      const res = await fetch("/api/pdf", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ payload, format, fileName }) });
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
  const canDownload = !!payload && !!preview && !preview.problem && !busy;
  const footer = payload
    ? <SheetFooter primary={{ label: phase === "rendering" ? "Rendering…" : "Download PDF", onClick: download, disabled: !canDownload, busy: phase === "rendering", busyLabel: "Rendering…" }} secondary={{ label: phase === "building" ? "Tailoring…" : "Build again", onClick: build, disabled: busy || !hasMaster }} />
    : <SheetFooter primary={{ label: phase === "building" ? "Tailoring…" : "Build the PDF", onClick: build, disabled: busy || !hasMaster, busy: phase === "building", busyLabel: "Tailoring…" }} secondary={{ label: "Cancel", onClick: onClose }} />;

  return (
    <Sheet title={`CV PDF — ${app.company}`} eyebrow={`Tracker · ${app.role}`} size="lg" dock="right" onClose={onClose} dirty={busy} footer={footer}
      description="career-ops' pdf mode: your CV tailored to this posting, in the ATS-clean template, rendered to a PDF you download. The tailoring is saved on the row, so the same file downloads again without a new run.">
      <div className="space-y-5">
        {!hasMaster && <p className="fact">Fill in <span className="font-semibold text-jh-ink">Profile › CV</span> first — the PDF can only carry what&rsquo;s there.</p>}
        {!app.tailoredCv && hasMaster && <p className="text-sm text-jh-mute">No tailored CV on this row yet: the payload is tailored straight from your CV. Draft the <span className="font-semibold text-jh-ink">Tailored CV</span> first if you want to review the wording before it becomes a PDF.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <label className="label mb-0" htmlFor="pdf-format">Paper</label>
          <select id="pdf-format" className="field h-9 w-auto py-0" value={format} onChange={(e) => setFormat(e.target.value as PageFormat)} disabled={busy}>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
          {app.cvPdfAt && <span className="text-sm text-jh-mute">Last downloaded {fmtDate(app.cvPdfAt)}</span>}
          {downloaded && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Downloaded</p>}
        </div>
        {phase === "building" && <p className="flex items-center gap-2 text-sm text-jh-mute"><span className="inline-block h-1.5 w-1.5 rounded-full bg-jh-mute animate-pulse" aria-hidden /> Tailoring your CV into the render payload… {streamed > 0 && <span className="font-mono text-xs">{Math.round(streamed / 1000)}k</span>}</p>}
        {preview?.problem && <p role="alert" className="text-sm text-jh-red"><span className="font-display font-semibold">Won&rsquo;t render:</span> {preview.problem}</p>}
        {(warnings.length > 0 || (preview?.warnings.length ?? 0) > 0) && <ul className="text-xs text-jh-mute list-disc pl-4">{[...warnings, ...(preview?.warnings ?? [])].map((w, i) => <li key={i}>{w}</li>)}</ul>}
        {notes && <section className="space-y-1"><p className="label">Notes from the tailoring</p><p className="fact whitespace-pre-wrap text-sm">{notes}</p></section>}
        {preview?.html ? (
          <div className="rounded-sm border border-jh-line bg-jh-mist/40 p-2">
            <iframe title="CV preview" srcDoc={preview.html} sandbox="" className="h-[70vh] w-full rounded-sm bg-white" />
          </div>
        ) : phase !== "building" && (
          <div className="mx-auto max-w-md py-6 text-center">
            <FileDown className="mx-auto h-6 w-6 text-jh-mute" strokeWidth={1.5} aria-hidden />
            <p className="mt-2 font-display font-semibold text-jh-ink">No PDF built yet</p>
            <p className="mt-1 text-sm text-jh-mute">The model turns your CV into career-ops&rsquo; render payload; you see the exact page before you download it.</p>
          </div>
        )}
        {payload && !busy && <p className="text-xs text-jh-mute flex items-center gap-1"><Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /> Downloads as <span className="font-mono">{cvFileStem(payload.candidate?.name ?? "", app.company, pipeline.today)}.pdf</span>. Nothing is submitted or sent from JobHackers.</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}

function parseSaved(text: string | undefined): CvPayload | null {
  if (!text) return null;
  try { const v = JSON.parse(text); return v && typeof v === "object" && !Array.isArray(v) ? (v as CvPayload) : null; } catch { return null; }
}
