"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ARTEFACTS_IMPORT_HREF } from "@/lib/nav";
import { Check, ChevronRight } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { doneToday, withDone, withoutDone, type TodayDoneDoc } from "@/lib/today/done";
import { connectedAccounts, type MailboxSettings } from "@/lib/mail/types";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { STATE_LABEL, isBestFit } from "@/lib/pipeline/stages";
import { URGENCY_LABEL, isDue, type FollowupEntry } from "@/lib/pipeline/followups";
import { LogFollowupSheet } from "./FollowupSheets";
import type { Profile } from "@/lib/pipeline/types";
import { daysBetween, type Thread } from "@/lib/pipeline/cadence";
import { appHref } from "@/lib/pipeline/routes";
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
  const { data: mailbox } = useLiveDoc<MailboxSettings>(user ? paths.mailbox(user.uid) : null);
  // Done: a row hides until tomorrow, on every device; it comes back then if it still needs you.
  const { data: doneDoc } = useLiveDoc<TodayDoneDoc>(user ? paths.todayDone(user.uid) : null);
  const done = useMemo(() => doneToday(doneDoc, p.today), [doneDoc, p.today]);
  const [lastDone, setLastDone] = useState<string | null>(null);
  const markDone = (key: string) => { if (!user) return; setLastDone(key); void mergeDoc(paths.todayDone(user.uid), { ...withDone(doneDoc, p.today, key) }); };
  const undoDone = (keys?: string[]) => { if (!user) return; setLastDone(null); void mergeDoc(paths.todayDone(user.uid), { ...withoutDone(doneDoc, p.today, keys) }); };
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

  // One list, most urgent first, instead of seven stacked sections: each row says what kind of task it is, why now,
  // and carries the same action it had before. Types with nothing to do don't appear.
  const queue = useMemo(() => {
    const out: QueueItem[] = [];
    for (const e of due) {
      const hot = e.urgency === "urgent" || e.urgency === "overdue";
      out.push({ key: `f:${e.application.id}`, rank: hot ? 0 : 2, kind: "Follow-up", flag: URGENCY_LABEL[e.urgency], hot, href: appHref(e.application.id),
        title: <>{e.application.company} <Sub>— {e.application.role}</Sub></>,
        detail: `${STATE_LABEL[e.application.state]} · ${e.followupCount === 0 ? `applied ${e.daysSinceApplication} d ago, no follow-ups yet` : `${e.followupCount} follow-up${e.followupCount === 1 ? "" : "s"}, last ${e.daysSinceLastFollowup} d ago`}`,
        actions: <>{e.contacts.length > 0 && <button type="button" onClick={() => draftTo(e)} className="btn-secondary btn-sm">Draft</button>}<button type="button" onClick={() => setLogging(e)} className="btn-secondary btn-sm">Log</button></> });
    }
    for (const t of replied) out.push({ key: `r:${t.contact.id}`, rank: 0, kind: "Reply", hot: true, onOpen: () => setReply(t),
      title: <>{t.contact.name} <Sub>· {t.contact.company}</Sub></>, detail: `replied ${fmtDate(t.lastIn!.at)}${t.lastIn?.replyType ? ` · ${t.lastIn.replyType}` : ""}`,
      actions: <button type="button" onClick={() => setCompose(t)} className="btn-secondary btn-sm">Answer</button> });
    for (const t of takeHomes) {
      const hot = t.overdue || t.warn;
      out.push({ key: `t:${t.app.id}:${t.subject}`, rank: hot ? 0 : 1, kind: "Take-home", hot, href: appHref(t.app.id, "interview"),
        title: <>{t.app.company} <Sub>— {t.subject}</Sub></>, detail: `${t.platform}${t.deliverable ? ` · ${t.deliverable}` : ""}${t.deadlineLocal ? ` · due ${t.deadlineLocal}` : " · no deadline recorded"}`,
        when: t.hoursLeft === null ? "—" : t.overdue ? "overdue" : t.hoursLeft < 24 ? `${Math.max(1, Math.round(t.hoursLeft))} h` : `${Math.round(t.hoursLeft / 24)} d` });
    }
    for (const r of closing.closingSoon) out.push({ key: `c:${r.app.id}`, rank: r.daysLeft <= 2 ? 0 : 1, kind: "Closing soon", hot: r.daysLeft <= 2, href: appHref(r.app.id),
      title: <>{r.app.company} <Sub>— {r.app.role}</Sub></>, detail: `${r.marker} ${fmtDate(r.closes)} · from the ${r.source === "notes" ? "notes" : "posting"}${r.allDates ? ` · also ${r.allDates.slice(1).map(fmtDate).join(", ")}` : ""}`,
      when: r.daysLeft === 0 ? "today" : r.daysLeft === 1 ? "tomorrow" : `${r.daysLeft} days` });
    for (const r of closing.overdue) out.push({ key: `co:${r.app.id}`, rank: 2, kind: "Closing date passed", href: appHref(r.app.id),
      title: <>{r.app.company} <Sub>— {r.app.role}</Sub></>, detail: `${r.marker} ${fmtDate(r.closes)} — passed. Still open? Check, or discard it.`, when: `${r.daysOverdue} d ago` });
    for (const a of bestFit) out.push({ key: `d:${a.id}`, rank: 3, kind: "Decide", score: a.score, href: appHref(a.id),
      title: <>{a.company} <Sub>— {a.role}</Sub></>, detail: `scored ${a.score?.toFixed(1)} · evaluated ${fmtDate(a.stateAt)} · apply or skip?` });
    for (const c of reeval.candidates) out.push({ key: `e:${c.app.id}`, rank: 4, kind: "Re-score", score: c.app.score, href: appHref(c.app.id),
      title: <>{c.app.company} <Sub>— {c.app.role}</Sub></>, detail: `evaluated ${fmtDate(c.evaluated)} · since then: ${c.changedSince.map((x) => `${SOURCE_LABEL[x.source] ?? x.source} (${fmtDate(x.changed)})`).join(", ")}` });
    return out.sort((a, b) => a.rank - b.rank);
  }, [due, replied, takeHomes, closing, bestFit, reeval]); // eslint-disable-line react-hooks/exhaustive-deps -- draftTo/setters are stable per render
  const shown = queue.filter((q) => !done.has(q.key));
  const hiddenDone = queue.length - shown.length;
  const hotCount = shown.filter((q) => q.hot).length;
  const summary = p.loading ? "Your action queue for today." : shown.length === 0 ? (queue.length ? "You're all caught up for today." : "Nothing needs you right now.") : `${shown.length} ${shown.length === 1 ? "thing needs" : "things need"} you today${hotCount ? `. ${hotCount} ${hotCount === 1 ? "is" : "are"} urgent` : ""}.`;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title={name ? `${greet}, ${name}` : greet} intro={summary} />

      {!workbookLoading && <OnboardingBanner workbook={workbook} mailOn={connectedAccounts(mailbox).length > 0} />}

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : nothing ? (
        <div className="card p-6">
          <EmptyState title={p.applications.length === 0 ? "A clean slate" : "You're all caught up."} body={p.applications.length === 0 ? "Bring in your CV and LinkedIn so your profile fills itself, then paste the first posting you're about to apply to." : "Every follow-up is sent or not yet owed, every reply answered, no fresh matches waiting, every evaluated role at 4.0 or more applied to."}
            action={p.applications.length === 0 ? <><Link href={ARTEFACTS_IMPORT_HREF} className="btn-primary btn-sm">Import my CV &amp; LinkedIn</Link><Link href="/profile/narrative" className="btn-secondary btn-sm">Open your True North</Link></> : <Link href="/pipeline" className="btn-secondary btn-sm">Open pipeline</Link>} />
        </div>
      ) : (
        <>
          {lastDone && done.has(lastDone) && (
            <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-jh-mute">Marked done for today. <button type="button" className="link text-sm" onClick={() => undoDone([lastDone])}>Undo</button></p>
          )}
          {queue.length > 0 && shown.length === 0 && (
            <div className="card p-6"><EmptyState title="You're all caught up" body={`Nothing left to chase, answer or decide today. ${hiddenDone} marked done; anything that still needs you comes back tomorrow.`} action={<button type="button" className="btn-secondary btn-sm" onClick={() => undoDone()}>Show them again</button>} /></div>
          )}
          {shown.length > 0 && (
            <section className="space-y-3" aria-label="Your action queue">
              <SectionHeading count={shown.length} right={due.length ? <Link href="/followups" className="link text-sm">Open follow-ups →</Link> : undefined}>To do</SectionHeading>
              <ol className="rows card px-4">{shown.map((q) => <QueueRow key={q.key} item={q} onDone={() => markDone(q.key)} />)}</ol>
              {hiddenDone > 0 && <p className="text-xs text-jh-mute"><Mono>{hiddenDone}</Mono> marked done today. <button type="button" className="link text-xs" onClick={() => undoDone()}>Show them again</button></p>}
              {takeHomes.length > 0 && <p className="text-xs text-jh-mute">Take-homes turn red inside {ASSESSMENT_WARN_HOURS} hours. Record the submission on the application once it&rsquo;s in.</p>}
              {closingCount > 0 && <p className="text-xs text-jh-mute">Closing dates come from an evaluated role&rsquo;s notes (&ldquo;closes Oct 22&rdquo;, &ldquo;deadline 2026-10-22&rdquo;) or its saved posting, within 7 days.</p>}
              {reeval.candidates.length > 0 && <p className="text-xs text-jh-mute">Re-score: the score was set against what your profile said then. Evaluate again where the change matters — nothing is re-scored for you.</p>}
            </section>
          )}
          {closing.unparsed.length > 0 && <p className="text-xs text-jh-mute">Couldn&rsquo;t read a closing date: {closing.unparsed.map((u) => `${u.app.company} (“${u.text}” — ${u.reason})`).join("; ")}. Write it as 2026-10-22 or Oct 22, 2026.</p>}

          {/* Fresh matches live in the Pipeline inbox: one line here, not a second list. */}
          <Link href={fresh.length ? "/pipeline?tab=inbox" : "/explore"} className="card flex items-center justify-between gap-3 p-4 transition-colors duration-200 ease-out hover:bg-jh-mist/60">
            <span className="min-w-0">
              <span className="block font-display text-ui font-semibold text-jh-ink">{fresh.length ? <><Mono>{fresh.length}</Mono> fresh {fresh.length === 1 ? "match" : "matches"} this week</> : "No fresh matches — yet"}</span>
              <span className="block truncate text-sm text-jh-mute">{fresh.length ? `In your Pipeline inbox${fresh[0] ? ` · best: ${fresh[0].company} — ${fresh[0].role}` : ""}` : "Find new roles"}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-jh-mute-2" aria-hidden />
          </Link>
        </>
      )}

      {compose && <ComposerSheet thread={compose} pipeline={p} onClose={() => setCompose(null)} />}
      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
      {logging && <LogFollowupSheet entry={logging} pipeline={p} onClose={() => setLogging(null)} />}
    </div>
  );
}

interface QueueItem {
  key: string; rank: number; kind: string; flag?: string; hot?: boolean; score?: number | null;
  title: ReactNode; detail: string; when?: string; href?: string; onOpen?: () => void; actions?: ReactNode;
}
const Sub = ({ children }: { children: ReactNode }) => <span className="font-body text-sm font-normal text-jh-mute">{children}</span>;

function QueueRow({ item: q, onDone }: { item: QueueItem; onDone: () => void }) {
  const titleId = `q-${q.key.replace(/[^\w-]/g, "_")}`;
  const body = (
    <span className="min-w-0">
      <span className="flex min-w-0 items-center gap-2">
        <span className={`shrink-0 rounded-xs px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${q.hot ? "bg-jh-red-soft text-jh-red" : "bg-jh-mist text-jh-body"}`}>{q.kind}{q.flag ? ` · ${q.flag}` : ""}</span>
        <span id={titleId} className="truncate font-display text-ui font-semibold text-jh-ink">{q.title}</span>
      </span>
      <span className="mt-0.5 block truncate text-sm text-jh-mute">{q.detail}</span>
    </span>
  );
  const cls = "min-w-0 -mx-2 px-2 rounded-sm text-left transition-colors duration-200 ease-out hover:bg-jh-mist/60";
  return (
    <li className="row grid-cols-[minmax(0,1fr)_auto]">
      {q.href ? <Link href={q.href} className={cls}>{body}</Link> : q.onOpen ? <button type="button" onClick={q.onOpen} className={cls}>{body}</button> : body}
      <span className="flex items-center gap-1">
        {typeof q.score === "number" && <ScoreMark score={q.score} />}
        {q.when && <Mono className={q.hot ? "font-semibold text-jh-red" : ""}>{q.when}</Mono>}
        {q.actions}
        {!q.actions && q.href && <ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden />}
        <button type="button" onClick={onDone} className="icon-btn" aria-label={`Done for today: ${q.kind}`} aria-describedby={titleId} title="Done for today. It comes back tomorrow if it still needs you."><Check className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
      </span>
    </li>
  );
}
