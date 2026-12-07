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
import { daysBetween, type Thread } from "@/lib/pipeline/cadence";
import { appHref } from "@/lib/pipeline/routes";
import PipelineRow from "./PipelineRow";
import { EmptyState, Mono, ScoreMark, SectionHeading, fmtDate } from "./shared";
import ComposerSheet from "./ComposerSheet";
import ReplySheet from "./ReplySheet";

// career-ops' Today (web /): your action queue — follow-ups due, replies to answer, fresh matches this week, and
// evaluated roles awaiting your decision. A to-do, not a dashboard.
export default function TodayView() {
  const p = usePipeline();
  const { user } = useAuth();
  const { data: profile } = useLiveDoc<Profile>(user ? paths.profile(user.uid) : null);
  const [compose, setCompose] = useState<Thread | null>(null);
  const [reply, setReply] = useState<Thread | null>(null);

  const due = useMemo(() => p.threads.filter((t) => t.status === "due").sort((a, b) => (b.silentDays ?? 0) - (a.silentDays ?? 0)), [p.threads]);
  const replied = useMemo(() => p.threads.filter((t) => t.status === "replied"), [p.threads]);
  const bestFit = useMemo(() => p.applications.filter((a) => isBestFit(a.score) && (a.state === "evaluated" || a.state === "discovered")).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), [p.applications]);

  // Fresh matches: what the scan put in the inbox in the last 7 days, best triage first.
  const fresh = useMemo(() => p.applications.filter((a) => a.state === "discovered" && daysBetween(a.stateAt, p.today) <= 7).sort((a, b) => (b.triage?.score ?? -1) - (a.triage?.score ?? -1)), [p.applications, p.today]);
  const name = profile?.firstName?.trim();
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const nothing = !p.loading && due.length === 0 && replied.length === 0 && fresh.length === 0 && bestFit.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title={name ? `${greet}, ${name}` : greet} intro={`${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} — your action queue for today, in one place.`} />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : nothing ? (
        <div className="card p-5">
          <EmptyState title={p.applications.length === 0 ? "A clean slate" : "You're all caught up."} body={p.applications.length === 0 ? "Bring in your CV and LinkedIn so your profile fills itself, then paste the first posting you're about to apply to." : "Every follow-up is sent or not yet owed, every reply answered, no fresh matches waiting, every evaluated role at 4.0 or more applied to."}
            action={p.applications.length === 0 ? <><Link href="/intake" className="btn-primary btn-sm">Start with intake</Link><Link href="/profile/narrative" className="btn-secondary btn-sm">Open your profile</Link></> : <Link href="/pipeline" className="btn-secondary btn-sm">Open pipeline</Link>} />
        </div>
      ) : (
        <>
          <section className="space-y-3" aria-label="Follow-ups due">
            <SectionHeading count={due.length}>Follow-ups due</SectionHeading>
            {due.length === 0 ? <p className="text-sm text-jh-mute">Nothing to chase.</p> : (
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
            {replied.length === 0 ? <p className="text-sm text-jh-mute">Nobody&rsquo;s waiting on you.</p> : (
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

          <section className="space-y-3" aria-label="Fresh matches this week">
            <SectionHeading count={fresh.length} right={fresh.length > 5 ? <Link href="/pipeline?tab=inbox" className="link text-sm">See all {fresh.length} →</Link> : undefined}>Fresh matches this week</SectionHeading>
            {fresh.length === 0 ? <p className="text-sm text-jh-mute">No fresh matches — yet. <Link href="/explore" className="link text-sm">Find new roles</Link></p> : (
              <ol className="rows">{fresh.slice(0, 5).map((a) => <PipelineRow key={a.id} app={a} today={p.today} />)}</ol>
            )}
          </section>

          <section className="space-y-3" aria-label="Awaiting your decision">
            <SectionHeading count={bestFit.length}>Awaiting your decision</SectionHeading>
            {bestFit.length === 0 ? <p className="text-sm text-jh-mute">Every job that scored 4.0 or better has an application.</p> : (
              <ol className="rows">{bestFit.map((a) => (
                <li key={a.id}>
                  <Link href={appHref(a.id)} className="row grid-cols-[2.5rem_minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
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
