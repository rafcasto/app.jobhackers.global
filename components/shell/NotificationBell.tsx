"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveCollection } from "@/lib/firestore/db";
import { useLocalPref } from "@/lib/pipeline/localPref";
import { appHref } from "@/lib/pipeline/routes";
import { EVALUATE_HREF } from "@/lib/nav";
import type { Application } from "@/lib/pipeline/types";
import { evaluationNotices, unreadNotices, type EvaluationNotice } from "@/lib/pipeline/evaluationRunState";

// The bell: what the server's evaluations came to while you were elsewhere. Triage's Evaluate hands a row to the server
// and returns at once; when the report is in, the role is on Evaluate and the bell says so. Nothing is stored for it —
// each notice is read off its row's `evaluationRun` (lib/pipeline/evaluationRunState.ts); only "seen up to" is kept, in
// this browser.
const SEEN_KEY = "jh.bell.seenAt";
const parseSeen = (raw: string | null) => Number(raw) || 0;

/** What a notice says and where it leads. An evaluated role is decided on the Evaluate page. */
function line(n: EvaluationNotice): { text: string; href: string; tone: string } {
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

/** `placement`: where the panel opens — beside the sidebar's brand, or under the phone's header. */
export default function NotificationBell({ placement, className = "" }: { placement: "sidebar" | "header"; className?: string }) {
  const { user } = useAuth();
  const { data: applications } = useLiveCollection<Application>(user?.uid, paths.applications, "createdAt");
  const [seenAt, setSeenAt] = useLocalPref<number>(SEEN_KEY, parseSeen, String);
  const [open, setOpen] = useState(false);
  /** "Seen up to" as it was when the panel opened, so what's new stays marked while it's open. */
  const [seenBefore, setSeenBefore] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const notices = evaluationNotices(applications);
  const unread = unreadNotices(notices, seenAt);
  const running = notices.filter((n) => n.kind === "running").length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  function toggle() {
    if (!open) { setSeenBefore(seenAt); setSeenAt(Date.now()); }
    setOpen(!open);
  }
  const label = unread > 0 ? `Notifications: ${unread} new` : running > 0 ? `Notifications: ${running} evaluating` : "Notifications";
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
      <span className="sr-only" role="status">{unread > 0 ? `${unread} evaluation${unread === 1 ? "" : "s"} finished` : ""}</span>
      {open && (
        <div role="region" aria-label="Notifications"
          className={`z-50 overflow-hidden rounded-md border border-jh-line bg-white shadow-jh-2 ${placement === "sidebar" ? "absolute left-0 top-full mt-2 w-80" : "fixed inset-x-4 top-[60px]"}`}>
          <p className="fl-eyebrow border-b border-jh-line px-4 py-3">Evaluations</p>
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-jh-mute">Nothing yet. Press Evaluate on a role in Triage: it runs in the background and you&rsquo;ll hear here when it&rsquo;s done.</p>
          ) : (
            <ol className="max-h-[60vh] overflow-y-auto">
              {notices.map((n) => {
                const l = line(n), fresh = n.kind !== "running" && n.at > seenBefore;
                return (
                  <li key={n.id} className="border-t border-jh-line first:border-t-0">
                    <Link href={l.href} onClick={() => setOpen(false)} className={`flex items-start gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist ${fresh ? "bg-jh-red-tint/40" : ""}`}>
                      <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.kind === "running" ? "animate-pulse bg-jh-warn-dot" : fresh ? "bg-jh-red" : "bg-jh-line-2"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-sm font-medium leading-tight text-jh-ink">{n.company} · {n.role}</span>
                        <span className={`mt-0.5 block text-xs ${l.tone}`}>{l.text}</span>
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
