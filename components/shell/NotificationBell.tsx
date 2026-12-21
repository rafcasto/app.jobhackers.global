"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { markViewed, paths, useLiveCollection } from "@/lib/firestore/db";
import { appHref } from "@/lib/pipeline/routes";
import { EVALUATE_HREF } from "@/lib/nav";
import type { Application } from "@/lib/pipeline/types";
import { evaluationNotices, unreadNotices, type EvaluationNotice } from "@/lib/pipeline/evaluationRunState";
import { BACKGROUND_DRAFTS, draftNotices, type DraftNotice } from "@/lib/pipeline/draftRunState";

// The bell: what the server's runs came to while you were elsewhere, and still need you to look at. An evaluation or a
// slow draft (research, tailored CV, cover letter) is handed to the server and returns at once; when it's in, the bell
// says so. Nothing is stored for it — each notice is read off its row (lib/pipeline/evaluationRunState.ts,
// draftRunState.ts). A notice leaves only when that result is opened — from here or from its own page — and "viewed" is
// kept on the row, so every device agrees. Opening the bell clears nothing.

/** One line in the bell. `viewedField`: the row field that records the member opening it (none while it runs). */
interface Item { key: string; id: string; running: boolean; at: number; company: string; role: string; text: string; href: string; tone: string; viewedField: string | null }

/** What an evaluation notice says and where it leads. An evaluated role is decided on the Evaluate page. */
function evaluationLine(n: EvaluationNotice): { text: string; href: string; tone: string } {
  switch (n.kind) {
    case "running": return { text: "Evaluating…", href: appHref(n.id), tone: "text-jh-mute" };
    case "evaluated": return { text: `Evaluated${n.score !== null ? ` · ${n.score.toFixed(1)}/5` : ""}. Decide on Evaluate →`, href: EVALUATE_HREF, tone: "text-rb-green-dark" };
    case "skipped": return { text: "Evaluated: skipped by your rules. Open the report →", href: appHref(n.id, "evaluation"), tone: "text-jh-mute" };
    case "closed": return { text: "The posting has closed. Discarded.", href: appHref(n.id), tone: "text-jh-mute" };
    case "gate": return { text: "Needs your answer before it can be scored →", href: appHref(n.id, "evaluation", "run"), tone: "text-jh-red-deep" };
    case "review": return { text: "Report to review →", href: appHref(n.id, "evaluation", "run"), tone: "text-jh-red-deep" };
    case "error": return { text: "Evaluation failed. Open it to try again →", href: appHref(n.id, "evaluation", "run"), tone: "text-jh-red-deep" };
  }
}
function draftLine(n: DraftNotice): { text: string; tone: string } {
  const d = BACKGROUND_DRAFTS[n.key];
  return n.kind === "running" ? { text: `${d.label}: ${d.running.toLowerCase()}`, tone: "text-jh-mute" }
    : n.kind === "ready" ? { text: `${d.label} is ready. Open it →`, tone: "text-rb-green-dark" }
    : { text: `${d.label} failed. Open it to try again →`, tone: "text-jh-red-deep" };
}
/** The list: runs still going first, then what is waiting, newest first. */
function items(applications: readonly Application[]): Item[] {
  const evals = evaluationNotices(applications).map((n): Item => ({ key: `${n.id}:evaluation`, id: n.id, running: n.kind === "running", at: n.at, company: n.company, role: n.role, ...evaluationLine(n), viewedField: n.kind === "running" ? null : "evaluationRun.viewedAt" }));
  const drafts = draftNotices(applications).map((n): Item => ({ key: `${n.id}:${n.key}`, id: n.id, running: n.kind === "running", at: n.at, company: n.company, role: n.role, ...draftLine(n), href: appHref(n.id, "kit", BACKGROUND_DRAFTS[n.key].slug), viewedField: n.kind === "running" ? null : `draftRuns.${n.key}.viewedAt` }));
  return [...evals, ...drafts].sort((a, b) => Number(b.running) - Number(a.running) || b.at - a.at);
}

/** `placement`: where the panel opens — beside the sidebar's brand, or under the phone's header. */
export default function NotificationBell({ placement, className = "" }: { placement: "sidebar" | "header"; className?: string }) {
  const { user } = useAuth();
  const { data: applications } = useLiveCollection<Application>(user?.uid, paths.applications, "createdAt");
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const notices = items(applications);
  const running = notices.filter((n) => n.running).length;
  /** Waiting to be opened: the count on the bell. */
  const unread = notices.length - running;
  /** Following a notice is opening that result: it is marked viewed on the row and leaves the bell. */
  function follow(n: Item) {
    setOpen(false);
    if (user && n.viewedField) void markViewed(paths.application(user.uid, n.id), n.viewedField).catch(() => {});
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const toggle = () => setOpen(!open);
  const label = unread > 0 ? `Notifications: ${unread} to open` : running > 0 ? `Notifications: ${running} running` : "Notifications";
  return (
    <div ref={wrap} className="relative">
      <button type="button" onClick={toggle} aria-haspopup="true" aria-expanded={open} aria-label={label} title={label}
        className={`relative flex items-center justify-center rounded-sm text-jh-mute transition-colors duration-200 ease-out hover:bg-jh-mist hover:text-jh-ink ${className}`}>
        <Bell className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        {unread > 0
          ? <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-pill bg-jh-red px-1 font-mono text-[10px] font-semibold leading-none text-white" aria-hidden>{unread > 9 ? "9+" : unread}</span>
          : running > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-jh-warn-dot" aria-hidden />}
      </button>
      {/* Announced without opening: a run finishing is news wherever you are. */}
      <span className="sr-only" role="status">{unread > 0 ? `${unread} result${unread === 1 ? "" : "s"} ready to open` : ""}</span>
      {open && (
        <div role="region" aria-label="Notifications"
          className={`z-50 overflow-hidden rounded-md border border-jh-line bg-white shadow-jh-2 ${placement === "sidebar" ? "absolute left-0 top-full mt-2 w-80" : "fixed inset-x-4 top-[60px]"}`}>
          <p className="fl-eyebrow border-b border-jh-line px-4 py-3">Waiting for you</p>
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-jh-mute">Nothing waiting. Evaluations, company research, tailored CVs and cover letters run in the background: each shows here when it&rsquo;s ready, and stays until you open it.</p>
          ) : (
            <ol className="max-h-[60vh] overflow-y-auto">
              {notices.map((n) => {
                return (
                  <li key={n.key} className="border-t border-jh-line first:border-t-0">
                    <Link href={n.href} onClick={() => follow(n)} className={`flex items-start gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist ${n.running ? "" : "bg-jh-red-tint/40"}`}>
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.running ? "animate-pulse bg-jh-warn-dot" : "bg-jh-red"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-sm font-medium leading-tight text-jh-ink">{n.company} · {n.role}</span>
                        <span className={`mt-0.5 block text-xs ${n.tone}`}>{n.text}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
