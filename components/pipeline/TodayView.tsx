"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { isBestFit } from "@/lib/pipeline/stages";
import type { Profile } from "@/lib/pipeline/types";
import type { Thread } from "@/lib/pipeline/cadence";
import { EmptyState, Mono, ScoreMark, SectionHeading, fmtDate } from "./shared";
import ComposerSheet from "./ComposerSheet";
import ReplySheet from "./ReplySheet";

// Home is a to-do, not a dashboard (docs/UX_RECOMMENDATION.md §2): three short lists and nothing else.
export default function TodayView() {
  const p = usePipeline();
  const { user } = useAuth();
  const { data: profile } = useLiveDoc<Profile>(user ? paths.profile(user.uid) : null);
  const [compose, setCompose] = useState<Thread | null>(null);
  const [reply, setReply] = useState<Thread | null>(null);

  const due = useMemo(() => p.threads.filter((t) => t.status === "due").sort((a, b) => (b.silentDays ?? 0) - (a.silentDays ?? 0)), [p.threads]);
  const replied = useMemo(() => p.threads.filter((t) => t.status === "replied"), [p.threads]);
  const bestFit = useMemo(() => p.applications.filter((a) => isBestFit(a.score) && (a.state === "evaluated" || a.state === "discovered")).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), [p.applications]);

  const name = profile?.firstName?.trim();
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const nothing = !p.loading && due.length === 0 && replied.length === 0 && bestFit.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title={name ? `${greet}, ${name}` : greet} intro={new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : nothing ? (
        <div className="card p-5">
          <EmptyState title={p.applications.length === 0 ? "A clean slate" : "Nothing due. Go live your life."} body={p.applications.length === 0 ? "Bring in your CV and LinkedIn so the Compass fills itself, then paste the first posting you're about to apply to." : "Every follow-up is sent or not yet owed, every reply answered, every best-fit job applied to."}
            action={p.applications.length === 0 ? <><Link href="/intake" className="btn-primary btn-sm">Start with intake</Link><Link href="/compass/narrative" className="btn-secondary btn-sm">Open the Compass</Link></> : <Link href="/pipeline/tracker" className="btn-secondary btn-sm">Open the tracker</Link>} />
        </div>
      ) : (
        <>
          <section className="space-y-3" aria-label="Due today">
            <SectionHeading count={due.length}>Due today</SectionHeading>
            {due.length === 0 ? <p className="text-sm text-jh-mute">No follow-ups owed.</p> : (
              <ol className="rows">{due.map((t) => (
                <li key={t.contact.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                  <button type="button" onClick={() => setCompose(t)} className="min-w-0 text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{t.contact.name} <span className="font-body text-sm font-normal text-jh-mute">· {t.contact.company}</span></span>
                    <span className="block truncate text-sm text-jh-mute">silent <Mono className="text-jh-ink">{t.silentDays} d</Mono> · {t.position}</span>
                  </button>
                  <button type="button" onClick={() => setCompose(t)} className="btn-secondary btn-sm">Draft</button>
                </li>
              ))}</ol>
            )}
          </section>

          <section className="space-y-3" aria-label="Replies to answer">
            <SectionHeading count={replied.length}>Replies to answer</SectionHeading>
            {replied.length === 0 ? <p className="text-sm text-jh-mute">Nobody's waiting on you.</p> : (
              <ol className="rows">{replied.map((t) => (
                <li key={t.contact.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                  <button type="button" onClick={() => setReply(t)} className="min-w-0 text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{t.contact.name} <span className="font-body text-sm font-normal text-jh-mute">· {t.contact.company}</span></span>
                    <span className="block truncate text-sm text-jh-mute">replied {fmtDate(t.lastIn!.at)}{t.lastIn?.replyType ? ` · ${t.lastIn.replyType}` : ""}</span>
                  </button>
                  <button type="button" onClick={() => setCompose(t)} className="btn-secondary btn-sm">Answer</button>
                </li>
              ))}</ol>
            )}
          </section>

          <section className="space-y-3" aria-label="Best fit, not yet applied">
            <SectionHeading count={bestFit.length}>Best-fit, not yet applied</SectionHeading>
            {bestFit.length === 0 ? <p className="text-sm text-jh-mute">Every job that scored 4.0 or better has an application.</p> : (
              <ol className="rows">{bestFit.map((a) => (
                <li key={a.id}>
                  <Link href="/pipeline/tracker" className="row grid-cols-[2.5rem_minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="pt-0.5 text-right"><ScoreMark score={a.score} /></span>
                    <span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{a.company} <span className="font-body text-sm font-normal text-jh-mute">— {a.role}</span></span><span className="block truncate text-sm text-jh-mute">evaluated {fmtDate(a.stateAt)}</span></span>
                    <ChevronRight className="h-4 w-4 self-center text-jh-mute-2" aria-hidden />
                  </Link>
                </li>
              ))}</ol>
            )}
          </section>
        </>
      )}

      {compose && <ComposerSheet thread={compose} pipeline={p} onClose={() => setCompose(null)} />}
      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
    </div>
  );
}
