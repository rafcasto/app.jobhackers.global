"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, ExternalLink, File, FileText } from "lucide-react";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { appHref } from "@/lib/pipeline/routes";
import type { Workbook } from "@/lib/pipeline/types";
import { documentsFrom, printedPayload, type DocumentItem } from "@/lib/pipeline/documents";
import { renderPdf } from "@/lib/pipeline/pdfClient";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

// career-ops' web Documents page (web/src/app/documents/page.tsx): your generated CVs and cover letters as cards —
// title (document-title.mjs, vendored), filename, kind, date, page format — newest first. Upstream reads output/*.pdf;
// here a CV is the render payload saved on the row, printed on demand (the same file each time), and a cover letter
// is the draft saved in its Kit.
export default function DocumentsView() {
  const tx = useText(RECORDS_TEXT);
  const p = usePipeline();
  const { data: workbook } = useLiveDoc<Workbook>(p.uid ? paths.workbook(p.uid) : null);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const candidate = workbook?.contact?.name ?? "";
  const docs = documentsFrom(p.applications, candidate);

  async function open(doc: DocumentItem) {
    const app = p.applications.find((a) => a.id === doc.appId);
    const payload = app ? printedPayload(app, workbook?.["master-cv"]?.cv ?? "") : null;
    if (!p.user || !app || !payload) return;
    // Opened before the render so the browser keeps it as the click's window, not a pop-up.
    const win = window.open("", "_blank");
    setOpening(doc.id); setError(null);
    try {
      const blob = await renderPdf(p.user, payload, app.cvPdfFormat ?? "a4", doc.filename);
      const url = URL.createObjectURL(blob);
      (win ?? window).location.assign(url);
    } catch (e) {
      win?.close();
      setError(e instanceof Error ? e.message : "The PDF didn't render.");
    } finally { setOpening(null); }
  }

  const header = (
    <header>
      <span className="eyebrow">{tx("records.documents.artefacts")}</span>
      <h1 className="mt-1 text-3xl">{tx("records.documents.documents")}</h1>
      <p className="mt-1 text-jh-mute">{tx("records.documents.everything-you-generated-cvs-letters-prep")}</p>
      <p className="mt-1 text-sm text-jh-mute">{tx("records.documents.documents-your-generated-cvs-and-cover")}</p>
    </header>
  );

  if (p.loading) return <div className="mx-auto max-w-5xl space-y-6">{header}<p className="text-jh-mute animate-pulse">{tx("records.documents.loading-your-documents")}</p></div>;
  if (docs.length === 0) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center p-8 text-center">
          <div className="mb-4 rounded-full bg-jh-mist p-3 text-jh-mute"><FileText className="h-6 w-6" strokeWidth={1.5} aria-hidden /></div>
          <h2 className="text-lg font-medium text-jh-ink">{tx("records.documents.no-documents-found")}</h2>
          <p className="mt-1 max-w-md text-sm text-jh-mute">{tx("records.documents.open-an-application-and-choose-kit")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {header}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {docs.map((doc) => (
          <li key={doc.id} className="card flex flex-col justify-between p-4">
            <div>
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-jh-mist text-jh-ink">
                  {doc.kind === "cv" ? <FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden /> : <File className="h-4 w-4" strokeWidth={1.5} aria-hidden />}
                </div>
                <div className="min-w-0">
                  <h3 className="line-clamp-2 font-medium text-jh-ink" title={doc.title}>{doc.title}</h3>
                  <p className="truncate text-xs text-jh-mute" title={doc.filename}>{doc.filename}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-jh-mist px-2 py-0.5 text-jh-ink">{doc.kind === "cv" ? tx("records.documents.cv") : tx("records.documents.cover-letter")}</span>
                {doc.date && <span className="flex items-center gap-1 rounded-full border border-jh-line px-2 py-0.5 text-jh-mute"><Calendar className="h-3 w-3" strokeWidth={1.5} aria-hidden />{doc.date}</span>}
                {doc.format && <span className="rounded-full border border-jh-line px-2 py-0.5 uppercase text-jh-mute">{doc.format}</span>}
              </div>
            </div>
            <div className="mt-6 border-t border-jh-line pt-4">
              {doc.kind === "cv" ? (
                <button type="button" onClick={() => void open(doc)} disabled={!!opening || !p.user} className="btn-secondary btn-sm w-full justify-between">
                  {opening === doc.id ? tx("records.documents.rendering") : tx("records.documents.open-pdf")} <ExternalLink className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
                </button>
              ) : (
                <Link href={appHref(doc.appId, "kit", "cover-letter")} className="btn-secondary btn-sm w-full justify-between">
                  {tx("records.documents.open-cover-letter")}{" "}<ExternalLink className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
