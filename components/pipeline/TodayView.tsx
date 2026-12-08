"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { STATE_LABEL, isBestFit } from "@/lib/pipeline/stages";
import { URGENCY_LABEL, isDue, type FollowupEntry } from "@/lib/pipeline/followups";
import { LogFollowupSheet } from "./FollowupSheets";
import type { Profile } from "@/lib/pipeline/types";
import { daysBetween, type Thread } from "@/lib/pipeline/cadence";
import { appHref } from "@/lib/pipeline/routes";
import PipelineRow from "./PipelineRow";
import { EmptyState, Mono, ScoreMark, SectionHeading, fmtDate } from "./shared";
import ComposerSheet from "./ComposerSheet";
import ReplySheet from "./ReplySheet";
import OnboardingBanner from "./OnboardingBanner";
import { closingSoon } from "@/lib/pipeline/closingSoon";
import { reevalCandidates } from "@/lib/pipeline/sourceChanges";
import { ASSESSMENT_WARN_HOURS, openAcross } from "@/lib/pipeline/assessments";

const SOURCE_LABEL: Record<string, string> = { "cv.md": "your CV", "article-digest.md": "your proof points", "config/profile.yml": "your profile", "modes/_profile.md": "your narrative and targets" };
import type { Workbook } from "@/lib/pipeline/types";

// career-ops' Today (web /): your action queue — follow-ups due, replies to answer, fresh matches this week, and
// evaluated roles awaiting your decision. A to-do, not a dashboard.
export default function TodayView() {
  const p = usePipeline();
  const { user } = useAuth();
  const { data: profile } = useLiveDoc<Profile>(user ? paths.profile(user.uid) : null);
  const { data: workbook, loading: workbookLoading } = useLiveDoc<Workbook>(user ? paths.workbook(user.uid) : null);
  const [compose, setCompose] = useState<Thread | null>(null);
  const [reply, setReply] = useState<Thread | null>(null);

  // career-ops' cadence, per application: urgent and overdue first (followup-cadence.mjs).
  const due = useMemo(() => p.followups.filter(isDue), [p.followups]);
  const [logging, setLogging] = useState<FollowupEntry | null>(null);
  const draftTo = (e: FollowupEntry) => { const t = p.threads.find((x) => e.contacts.some((c) => c.id === x.contact.id)); if (t) setCompose(t); };
  const replied = useMemo(() => p.threads.filter((t) => t.status === "replied"), [p.threads]);
  const bestFit = useMemo(() => p.applications.filter((a) => isBestFit(a.score) && (a.state === "evaluated" || a.state === "discovered")).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), [p.applications]);

  // Fresh matches: what the scan put in the inbox in the last 7 days, best triage first.
  const fresh = useMemo(() => p.applications.filter((a) => a.state === "discovered" && daysBetween(a.stateAt, p.today) <= 7).sort((a, b) => (b.triage?.score ?? -1) - (a.triage?.score ?? -1)), [p.applications, p.today]);
  // closing-soon.mjs: evaluated roles whose posting closes within 7 days, from dates typed into the notes or the posting.
  const closing = useMemo(() => closingSoon(p.applications, p.today), [p.applications, p.today]);
  const closingCount = closing.closingSoon.length + closing.overdue.length;
  // reeval-candidates.mjs: evaluated roles scored before the CV or profile last changed — worth evaluating again.
  const reeval = useMemo(() => reevalCandidates(p.applications, p.events, profile?.sourcesChangedAt), [p.applications, p.events, profile?.sourcesChangedAt]);
  // assessment-log.mjs `open`: unsubmitted take-homes across the tracker, soonest deadline first.
  const [tz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const takeHomes = useMemo(() => openAcross(p.applications, tz), [p.applications, tz]);
  const name = profile?.firstName?.trim();
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const nothing = !p.loading && due.length === 0 && replied.length === 0 && fresh.length === 0 && bestFit.length === 0 && closingCount === 0 && closing.unparsed.length === 0 && reeval.candidates.length === 0 && takeHomes.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title={name ? `${greet}, ${name}` : greet} intro={`${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} — your action queue for today, in one place.`} />

      {!workbookLoading && <OnboardingBanner workbook={workbook} />}

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : nothing ? (
        <div className="card p-5">
          <EmptyState title={p.applications.length === 0 ? "A clean slate" : "You're all caught up."} body={p.applications.length === 0 ? "Bring in your CV and LinkedIn so your profile fills itself, then paste the first posting you're about to apply to." : "Every follow-up is sent or not yet owed, every reply answered, no fresh matches waiting, every evaluated role at 4.0 or more applied to."}
            action={p.applications.length === 0 ? <><Link href="/intake" className="btn-primary btn-sm">Start with intake</Link><Link href="/profile/narrative" className="btn-secondary btn-sm">Open your profile</Link></> : <Link href="/pipeline" className="btn-secondary btn-sm">Open pipeline</Link>} />
        </div>
      ) : (
        <>
          <section className="space-y-3" aria-label="Follow-ups due">
            <SectionHeading count={due.length} right={due.length ? <Link href="/followups" className="link text-sm">Open follow-ups →</Link> : undefined}>Follow-ups due</SectionHeading>
            {due.length === 0 ? <p className="text-sm text-jh-mute">Nothing to chase.</p> : (
              <ol className="rows">{due.map((e) => (
                <li key={e.application.id} className="row grid-cols-[minmax(0,1fr)_auto]">
                  <Link href={appHref(e.application.id)} className="min-w-0 -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{e.application.company} <span className="font-body text-sm font-normal text-jh-mute">— {e.application.role}</span></span>
                    <span className="block truncate text-sm text-jh-mute"><span className="font-semibold text-jh-red">{URGENCY_LABEL[e.urgency]}</span> · {STATE_LABEL[e.application.state]} · {e.followupCount === 0 ? `applied ${e.daysSinceApplication} d ago, no follow-ups yet` : `${e.followupCount} follow-up${e.followupCount === 1 ? "" : "s"}, last ${e.daysSinceLastFollowup} d ago`}</span>
                  </Link>
                  <span className="flex items-center gap-1">
                    {e.contacts.length > 0 && <button type="button" onClick={() => draftTo(e)} className="btn-secondary btn-sm">Draft</button>}
                    <button type="button" onClick={() => setLogging(e)} className="btn-secondary btn-sm">Log</button>
                  </span>
                </li>
              ))}</ol>
            )}
          </section>

          {takeHomes.length > 0 && (
            <section className="space-y-3" aria-label="Take-homes due">
              <SectionHeading count={takeHomes.length}>Take-homes due</SectionHeading>
              <ol className="rows">{takeHomes.map((t) => (
                <li key={`${t.app.id}:${t.subject}`}>
                  <Link href={appHref(t.app.id, "interview")} className="row grid-cols-[minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{t.app.company} <span className="font-body text-sm font-normal text-jh-mute">— {t.subject}</span></span><span className="block truncate text-sm text-jh-mute">{t.platform}{t.deliverable ? ` · ${t.deliverable}` : ""}{t.deadlineLocal ? ` · due ${t.deadlineLocal}` : " · no deadline recorded"}</span></span>
                    <Mono className={t.overdue || t.warn ? "self-center font-semibold text-jh-red" : "self-center"}>{t.hoursLeft === null ? "—" : t.overdue ? "overdue" : t.hoursLeft < 24 ? `${Math.max(1, Math.round(t.hoursLeft))} h` : `${Math.round(t.hoursLeft / 24)} d`}</Mono>
                  </Link>
                </li>
              ))}</ol>
              <p className="text-xs text-jh-mute">Red inside {ASSESSMENT_WARN_HOURS} hours. Record the submission on the application once it&rsquo;s in.</p>
            </section>
          )}

          {(closingCount > 0 || closing.unparsed.length > 0) && (
            <section className="space-y-3" aria-label="Closing soon">
              <SectionHeading count={closing.closingSoon.length}>Closing soon</SectionHeading>
              <ol className="rows">
                {closing.closingSoon.map((r) => (
                  <li key={r.app.id}>
                    <Link href={appHref(r.app.id)} className="row grid-cols-[minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                      <span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{r.app.company} <span className="font-body text-sm font-normal text-jh-mute">— {r.app.role}</span></span><span className="block truncate text-sm text-jh-mute">{r.marker} {fmtDate(r.closes)} · from the {r.source === "notes" ? "notes" : "posting"}{r.allDates ? ` · also ${r.allDates.slice(1).map(fmtDate).join(", ")}` : ""}</span></span>
                      <Mono className={r.daysLeft <= 2 ? "self-center font-semibold text-jh-red" : "self-center"}>{r.daysLeft === 0 ? "today" : r.daysLeft === 1 ? "tomorrow" : `${r.daysLeft} days`}</Mono>
                    </Link>
                  </li>
                ))}
                {closing.overdue.map((r) => (
                  <li key={r.app.id}>
                    <Link href={appHref(r.app.id)} className="row grid-cols-[minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                      <span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{r.app.company} <span className="font-body text-sm font-normal text-jh-mute">— {r.app.role}</span></span><span className="block truncate text-sm text-jh-mute">{r.marker} {fmtDate(r.closes)} — passed. Still open? Check, or discard it.</span></span>
                      <Mono className="self-center text-jh-mute">{r.daysOverdue} d ago</Mono>
                    </Link>
                  </li>
                ))}
              </ol>
              {closing.unparsed.length > 0 && <p className="text-xs text-jh-mute">Couldn&rsquo;t read a date: {closing.unparsed.map((u) => `${u.app.company} (“${u.text}” — ${u.reason})`).join("; ")}. Write it as 2026-10-22 or Oct 22, 2026.</p>}
              <p className="text-xs text-jh-mute">Evaluated roles with a closing date in their notes (&ldquo;closes Oct 22&rdquo;, &ldquo;deadline 2026-10-22&rdquo;) or in the saved posting, within 7 days.</p>
            </section>
          )}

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

          {reeval.candidates.length > 0 && (
            <section className="space-y-3" aria-label="Scored before your profile changed">
              <SectionHeading count={reeval.candidates.length}>Scored before your profile changed</SectionHeading>
              <ol className="rows">{reeval.candidates.map((c) => (
                <li key={c.app.id}>
                  <Link href={appHref(c.app.id)} className="row grid-cols-[2.5rem_minmax(0,1fr)_auto] -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                    <span className="pt-0.5 text-right"><ScoreMark score={c.app.score} /></span>
                    <span className="min-w-0"><span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{c.app.company} <span className="font-body text-sm font-normal text-jh-mute">— {c.app.role}</span></span><span className="block truncate text-sm text-jh-mute">evaluated {fmtDate(c.evaluated)} · since then: {c.changedSince.map((x) => `${SOURCE_LABEL[x.source] ?? x.source} (${fmtDate(x.changed)})`).join(", ")}</span></span>
                    <ChevronRight className="h-4 w-4 self-center text-jh-mute-2" aria-hidden />
                  </Link>
                </li>
              ))}</ol>
              <p className="text-xs text-jh-mute">The score was set against what your profile said then. Evaluate again where the change matters — nothing is re-scored for you.</p>
            </section>
          )}
        </>
      )}

      {compose && <ComposerSheet thread={compose} pipeline={p} onClose={() => setCompose(null)} />}
      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
      {logging && <LogFollowupSheet entry={logging} pipeline={p} onClose={() => setLogging(null)} />}
    </div>
  );
}
