"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import type { Application } from "@/lib/pipeline/types";

// The print view: a saved tailored CV or cover letter as one clean document, outside the app shell. The
// member presses Print and saves it as a PDF — career-ops' pdf mode without a headless browser on the server.
export default function PrintPage() {
  return <Suspense fallback={<p className="p-6 text-jh-mute animate-pulse">Opening…</p>}><PrintDoc /></Suspense>;
}

function PrintDoc() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const doc = params.get("doc") === "cover" ? "cover" : "cv";
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => { if (!loading && !user) router.replace("/login"); }, [loading, user, router]);
  const { data: app, loading: appLoading } = useLiveDoc<Application>(user ? paths.application(user.uid, id) : null);
  // Hooks before any early return. The tab title becomes the PDF's default file name.
  useEffect(() => { if (app) document.title = `${doc === "cover" ? "Cover letter" : "CV"} — ${app.company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`; }, [app, doc]);

  if (loading || !user || appLoading) return <p className="p-6 text-jh-mute animate-pulse">Opening…</p>;
  const text = doc === "cover" ? app?.coverLetter : app?.tailoredCv;
  const label = doc === "cover" ? "Cover letter" : "Tailored CV";

  if (!app || !text) {
    return (
      <div className="min-h-screen bg-jh-paper p-6">
        <p className="font-display font-semibold text-jh-ink">Nothing to print</p>
        <p className="mt-1 text-sm text-jh-mute">{!app ? "That application isn't on your tracker." : `No ${label.toLowerCase()} is saved on this row yet — draft it from the Kit and save it to the row.`}</p>
        <Link href="/pipeline/tracker" className="link mt-4 inline-block text-sm">Back to the tracker</Link>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-white">
      <div className="print-chrome sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-jh-line bg-jh-paper px-5 py-3">
        <Link href="/pipeline/tracker" className="quiet inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Tracker</Link>
        <p className="min-w-0 truncate text-sm text-jh-mute">{label} · {app.company} — {app.role}</p>
        <button type="button" onClick={() => window.print()} className="btn-primary btn-sm"><Printer className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Print / Save as PDF</button>
      </div>
      <article className="print-doc">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc === "cv" ? stripNotes(text) : text}</ReactMarkdown>
      </article>
    </div>
  );
}

/** The tailored CV ends with "## Tailoring notes" for the member's eyes — not for the page a recruiter reads. */
function stripNotes(md: string): string {
  const i = md.search(/^## Tailoring notes/im);
  return i > 0 ? md.slice(0, i).trimEnd() : md;
}
