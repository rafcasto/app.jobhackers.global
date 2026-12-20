"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BellOff, CalendarClock, ChevronDown, ChevronRight, Inbox, Mail, MailOpen, Plus, RefreshCw, X } from "lucide-react";
import MoreMenu from "@/components/shell/MoreMenu";
import InvitePaste from "./InvitePaste";
import WarmIntros from "./WarmIntros";
import PageHeader from "@/components/shell/PageHeader";
import { flowCrumb } from "@/lib/flow/steps";
import Segmented from "@/components/shell/Segmented";
import { usePipeline, type Pipeline } from "@/lib/pipeline/usePipeline";
import { URGENCY_LABEL, isDue, type FollowupEntry } from "@/lib/pipeline/followups";
import { appHref } from "@/lib/pipeline/routes";
import { patchDoc, paths, removeDoc, useLiveDoc } from "@/lib/firestore/db";
import { PROVIDER_LABEL, connectedAccounts, type MailboxSettings } from "@/lib/mail/types";
import { syncMailReplies } from "@/lib/mail/client";
import type { Thread } from "@/lib/pipeline/cadence";
import { CONTACT_TYPE_LABEL, STATE_LABEL } from "@/lib/pipeline/stages";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import ComposerSheet from "./ComposerSheet";
import ContactSheet from "./ContactSheet";
import ReplySheet from "./ReplySheet";
import MailSuggestions from "./MailSuggestions";
import MailView from "./MailView";
import { LogFollowupSheet, PinNextDateSheet, RetireFollowupSheet } from "./FollowupSheets";

type Tab = "followups" | "replied" | "mail" | "contacts";
type Filter = "all" | "overdue" | "cold";

// career-ops' Follow-ups (web /followups, followup-cadence.mjs): one row per active application — Applied,
// Responded, Assessment, Interview — with its urgency, next date and logged follow-ups. Log one, pin the next
// date, or draft it to a contact. Replies (reply-watch) and Contacts (contacto) are the people behind them.
// Every date is derived from the cadence in Config, never stored.
export default function MessagingView() {
  const p = usePipeline();
  const [tab, setTab] = useState<Tab>("followups");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [compose, setCompose] = useState<Thread | null>(null);
  const [reply, setReply] = useState<Thread | null>(null);
  const [adding, setAdding] = useState(false);
  const [logging, setLogging] = useState<FollowupEntry | null>(null);
  const [pinning, setPinning] = useState<FollowupEntry | null>(null);
  const [retiring, setRetiring] = useState<FollowupEntry | null>(null);
  const [showRetired, setShowRetired] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const { data: mailbox } = useLiveDoc<MailboxSettings>(p.uid ? paths.mailbox(p.uid) : null);
  const linked = connectedAccounts(mailbox);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  async function checkReplies() {
    if (!p.user) return;
    setSyncing(true); setSyncNote(null);
    try {
      const r = await syncMailReplies(p.user);
      const parts = [r.found && `${r.found} new repl${r.found === 1 ? "y" : "ies"} — classify ${r.found === 1 ? "it" : "them"} under Replies`, r.logged && `${r.logged} email${r.logged === 1 ? "" : "s"} you sent outside the app logged as follow-ups`, r.suggested && `${r.suggested} new ${r.suggested === 1 ? "person" : "people"} from your pipeline companies to add`].filter(Boolean);
      setSyncNote(r.errors.length ? r.errors.join(" · ") : parts.length ? `${parts.join(" · ")}.` : p.contacts.some((c) => c.email) ? "Nothing new." : "Add an email address to your contacts — mail with them is tracked, wherever the thread started.");
      if (r.found) setTab("replied");
    } catch (e) { setSyncNote(e instanceof Error ? e.message : "Couldn't check."); }
    finally { setSyncing(false); }
  }
  const revive = (e: FollowupEntry) => { if (p.uid) void patchDoc(paths.application(p.uid, e.application.id), { followupRetired: null }); };

  const lists = useMemo(() => ({
    replied: p.threads.filter((t) => t.status === "replied"),
    contacts: [...p.threads].sort((a, b) => a.contact.company.localeCompare(b.contact.company) || a.contact.name.localeCompare(b.contact.name)),
  }), [p.threads]);
  const never = p.threads.filter((t) => t.status === "none");
  const unplacedMail = p.touches.filter((t) => t.needsApplication && !t.applicationId).length;
  const due = p.followups.filter(isDue);
  const cold = p.followups.filter((e) => e.urgency === "cold");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return p.followups
      .filter((e) => filter === "all" || (filter === "overdue" ? isDue(e) : e.urgency === "cold"))
      .filter((e) => !q || `${e.application.company} ${e.application.role}`.toLowerCase().includes(q));
  }, [p.followups, filter, query]);

  const tabs = [
    { key: "followups" as Tab, label: "Due", badge: due.length ? { n: due.length, tone: "alert" as const } : p.followups.length ? { n: p.followups.length } : undefined },
    { key: "replied" as Tab, label: "Replies", badge: lists.replied.length ? { n: lists.replied.length } : undefined },
    { key: "mail" as Tab, label: "Mail", badge: unplacedMail ? { n: unplacedMail, tone: "alert" as const } : undefined },
    { key: "contacts" as Tab, label: "Contacts", badge: p.contacts.length ? { n: p.contacts.length } : undefined },
  ];
  const draftTo = (e: FollowupEntry) => { const t = p.threads.find((x) => e.contacts.some((c) => c.id === x.contact.id)); if (t) setCompose(t); };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={flowCrumb("followups", "Follow-ups")} title="Follow-ups" intro={linked.length ? "Keep your applications alive — a nudge beats silence. Nothing sends until you press Send; mail with your contacts is picked up by itself, wherever it started." : "Keep your applications alive — a nudge beats silence. Drafts only — you press send."}
        actions={<>
          {linked.length > 0 && <button type="button" onClick={checkReplies} disabled={syncing} className="btn-secondary btn-sm" title={`Look for replies in ${linked.map((a) => a.account.email).join(", ")}`}><RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} strokeWidth={1.5} aria-hidden /> {syncing ? "Checking…" : "Check replies"}</button>}
          <MoreMenu items={[
            { key: "reply", label: "Paste a reply", icon: Inbox, disabled: p.threads.length === 0, onSelect: () => setReply(lists.replied[0] ?? p.threads[0] ?? null) },
            { key: "invite", label: "Paste an invite or rejection", icon: MailOpen, onSelect: () => setInviteOpen(true) },
          ]} />
          <button type="button" onClick={() => setAdding(true)} className="btn-primary btn-sm"><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Add contact</button>
        </>} />

      {syncNote && <p role="status" className="text-sm text-jh-mute">{syncNote}</p>}
      {linked.length === 0 ? (
        <Link href="/settings#s-mail" className="card flex min-h-[44px] items-center gap-3 px-4 py-3 text-sm transition-colors duration-200 ease-out hover:bg-jh-mist">
          <Mail className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span><span className="font-semibold text-jh-ink">Connect your email</span> <span className="text-jh-mute">— send follow-ups from your own address, and replies show up by themselves.</span></span>
        </Link>
      ) : linked.some((a) => a.account.needsReconnect) && (
        <Link href="/settings#s-mail" className="card flex items-center gap-3 px-4 py-3 text-sm text-jh-red hover:bg-jh-mist"><Mail className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {linked.filter((a) => a.account.needsReconnect).map((a) => PROVIDER_LABEL[a.provider]).join(", ")} needs reconnecting — replies aren&rsquo;t being picked up.</Link>
      )}

      {inviteOpen && <InvitePaste pipeline={p} defaultOpen />}

      <Segmented items={tabs} value={tab} onChange={setTab} fill label="Follow-up lists" />

      {p.loading ? <p className="text-jh-mute animate-pulse">Computing cadence…</p> : (
        <>
          {tab === "followups" && !p.followupsEnabled ? (
            <div className="card p-6"><EmptyState title="Follow-ups are off" body="You turned follow-ups off in Settings (career-ops' follow_ups.enabled). Your logged follow-ups are kept; turn it back on to see due dates again." action={<Link href="/settings" className="btn-secondary btn-sm">Open Settings</Link>} /></div>
          ) : tab === "followups" && (p.followups.length === 0 && p.retiredFollowups.length === 0 ? (
            <div className="card p-6"><EmptyState title="Nothing to chase" body="Follow-ups start once an application is Applied. Mark one applied on the Pipeline and its first follow-up date appears here." action={<Link href="/pipeline?tab=tracked" className="btn-secondary btn-sm">Open board</Link>} /></div>
          ) : (
            <section className="space-y-3" aria-label="Follow-ups">
              {linked.length > 0 && <MailSuggestions pipeline={p} />}
              <p className="text-sm text-jh-mute">{due.length ? <span className="text-jh-red">Overdue follow-ups: <Mono>{due.length}</Mono></span> : "Follow-ups done."} · <Mono>{p.followups.length}</Mono> tracked{cold.length ? <> · <Mono>{cold.length}</Mono> cold</> : null}{p.retiredFollowups.length ? <> · <button type="button" className="link text-sm" aria-expanded={showRetired} onClick={() => setShowRetired(!showRetired)}><Mono>{p.retiredFollowups.length}</Mono> retired</button></> : null}</p>
              {showRetired && p.retiredFollowups.length > 0 && (
                <ol className="card divide-y divide-jh-line px-4" aria-label="Retired follow-ups">
                  {p.retiredFollowups.map((e) => (
                    <li key={e.application.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 truncate"><Link href={appHref(e.application.id)} className="font-semibold text-jh-ink hover:underline">{e.application.company}</Link> <span className="text-jh-mute">— {e.application.role} · retired {fmtDate(e.application.followupRetired?.setDate ?? "")}{e.application.followupRetired?.note ? ` — ${e.application.followupRetired.note}` : ""}</span></span>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => revive(e)}>Bring back</button>
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Segmented<Filter> label="Filter follow-ups" value={filter} onChange={setFilter} items={[{ key: "all", label: "All" }, { key: "overdue", label: "Overdue", ...(due.length ? { badge: { n: due.length, tone: "alert" as const } } : {}) }, { key: "cold", label: "Cold" }]} />
                <input className="field h-9 max-w-xs flex-1 py-0 text-sm" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search company or role…" aria-label="Search company or role" />
              </div>
              {shown.length === 0 ? <div className="card p-6"><EmptyState title="No matches" body="Nothing matches this filter." /></div> : (
                <ol className="rows">{shown.map((e) => <FollowupRow key={e.application.id} entry={e} pipeline={p} onLog={() => setLogging(e)} onPin={() => setPinning(e)} onRetire={() => setRetiring(e)} onDraft={e.contacts.length ? () => draftTo(e) : undefined} />)}</ol>
              )}
              <p className="text-xs text-jh-mute">career-ops&rsquo; cadence: first follow-up {p.cadence.applied_first} days after applying, then every {p.cadence.applied_subsequent}, cold after {p.cadence.applied_max_followups}; a company response every {p.cadence.responded_subsequent} days; a thank-you {p.cadence.interview_thankyou} day after an interview. <Link href="/settings" className="link text-xs">Change the cadence</Link></p>
            </section>
          ))}
          {tab === "replied" && <ThreadList threads={lists.replied} empty={{ title: "No replies to answer", body: linked.length ? "Mail from your contacts shows up by itself — threads you started here or in your own mailbox. Someone not saved as a contact? Paste it with Paste a reply." : "When someone writes back, paste it here and reply-watch classifies it." }} line={(t) => <>replied {fmtDate(t.lastIn!.at)}{t.lastIn?.mail && <> · {PROVIDER_LABEL[t.lastIn.mail.provider]}</>}{t.lastIn?.replyType ? <> · <span className="pill-neutral">{t.lastIn.replyType}</span></> : t.lastIn?.mail ? <> · <span className="text-jh-red">to classify</span></> : null}{t.lastIn?.body && <span className="block truncate">{t.lastIn.body}</span>}</>} action={(t) => (t.lastIn?.mail && !t.lastIn.replyType ? "Classify" : "Answer")} onAct={(t) => (t.lastIn?.mail && !t.lastIn.replyType ? setReply(t) : setCompose(t))} onOpen={setReply} />}
          {tab === "mail" && <MailView pipeline={p} />}
          {tab === "contacts" && <WarmIntros pipeline={p} />}
          {tab === "contacts" && (p.contacts.length === 0 ? (
            <div className="card p-6"><EmptyState title="No contacts yet" body="Add the hiring manager, recruiter or peer behind an application (career-ops' contacto). A contact on an application makes its due follow-ups urgent once the company has replied, and lets you draft them." action={<button type="button" onClick={() => setAdding(true)} className="btn-secondary btn-sm">Add contact</button>} /></div>
          ) : (
            <div className="space-y-8">
              <ThreadList threads={lists.contacts} empty={{ title: "No contacts yet", body: "" }} line={(t) => <>{t.contact.title}{t.contact.title && " · "}{CONTACT_TYPE_LABEL[t.contact.type]}{t.application ? <> · {t.application.company} — {t.application.role}</> : null}{t.touches.length ? <> · <Mono>{t.touches.length}</Mono> touches</> : null}</>} action={(t) => (t.status === "none" ? "Write" : undefined)} onAct={setCompose} onOpen={setCompose} />
              {never.length > 0 && <p className="text-xs text-jh-mute">{never.length} contact{never.length === 1 ? "" : "s"} you haven&rsquo;t written to yet.</p>}
            </div>
          ))}
        </>
      )}

      {compose && <ComposerSheet thread={compose} pipeline={p} onClose={() => setCompose(null)} />}
      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
      {adding && <ContactSheet pipeline={p} onClose={() => setAdding(false)} />}
      {logging && <LogFollowupSheet entry={logging} pipeline={p} onClose={() => setLogging(null)} />}
      {pinning && <PinNextDateSheet entry={pinning} pipeline={p} onClose={() => setPinning(null)} />}
      {retiring && <RetireFollowupSheet entry={retiring} pipeline={p} onClose={() => setRetiring(null)} />}
    </div>
  );
}

/** One application's follow-up row — career-ops' followups-view columns as a row: urgency, next date, days since applying and since the last follow-up, the log. */
function FollowupRow({ entry: e, pipeline, onLog, onPin, onRetire, onDraft }: { entry: FollowupEntry; pipeline: Pipeline; onLog: () => void; onPin: () => void; onRetire: () => void; onDraft?: () => void }) {
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const a = e.application;
  const tone = e.urgency === "urgent" || e.urgency === "overdue" ? "text-jh-red font-semibold" : e.urgency === "cold" ? "text-jh-mute" : "text-jh-mute";
  async function remove(id: string) {
    if (!pipeline.uid) return;
    if (removing !== id) { setRemoving(id); return; }
    await removeDoc(paths.touch(pipeline.uid, id)); setRemoving(null);
  }
  return (
    <li className="py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <Link href={appHref(a.id)} className="block truncate font-display text-ui font-semibold text-jh-ink hover:underline">{a.company} <span className="font-body text-sm font-normal text-jh-mute">— {a.role}</span></Link>
          <p className="truncate text-sm text-jh-mute">
            <span className={tone}>{URGENCY_LABEL[e.urgency]}</span>
            {" · "}{STATE_LABEL[a.state]}{typeof a.score === "number" ? <> · <Mono>{a.score.toFixed(1)}</Mono></> : null}
            {" · "}applied <Mono>{e.daysSinceApplication} d</Mono> ago
            {" · "}{e.followupCount === 0 ? "no follow-ups yet" : <><Mono>{e.followupCount}</Mono> follow-up{e.followupCount === 1 ? "" : "s"}, last <Mono>{e.daysSinceLastFollowup} d</Mono> ago</>}
          </p>
          <p className="truncate text-sm">
            {e.nextFollowupDate ? <>Next <Mono className="text-jh-ink">{fmtDate(e.nextFollowupDate)}</Mono>{e.daysUntilNext !== null && <span className="text-jh-mute"> ({e.daysUntilNext < 0 ? `${-e.daysUntilNext} d overdue` : e.daysUntilNext === 0 ? "today" : `in ${e.daysUntilNext} d`})</span>}{e.nextOverride && <span className="text-jh-mute" title="Pinned to this date — cleared when you log a follow-up"> · pinned manually</span>}</> : <span className="text-jh-mute">No next date — the lead has gone cold.</span>}
            {e.contacts.length > 0 && <span className="text-jh-mute"> · Suggested contacts: {e.contacts.map((c) => c.name).join(", ")}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          {onDraft && <button type="button" onClick={onDraft} className="btn-secondary btn-sm">Draft</button>}
          <button type="button" onClick={onLog} className="btn-secondary btn-sm" aria-label={`Log follow-up for ${a.company}`}>Log</button>
          <MoreMenu iconOnly label={`More for ${a.company}`} items={[{ key: "pin", label: "Pin the next follow-up date", icon: CalendarClock, onSelect: onPin }, { key: "retire", label: "Stop following up", icon: BellOff, onSelect: onRetire }]} />
          {e.followupCount > 0 && <button type="button" onClick={() => setOpen(!open)} className="icon-btn" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} follow-up history for ${a.company}`}><ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden /></button>}
        </div>
      </div>
      {open && (
        <ol className="mt-2 space-y-1 border-l border-jh-line pl-3">
          {e.followups.map((f) => (
            <li key={f.id} className="flex items-start justify-between gap-2 text-sm">
              <span className="min-w-0"><Mono>{fmtDate(f.date)}</Mono> · {f.channel}{f.contact ? ` · ${f.contact}` : ""}{f.notes ? <span className="block truncate text-jh-mute">{f.notes}</span> : null}</span>
              {removing === f.id
                ? <span className="flex items-center gap-1"><button type="button" onClick={() => remove(f.id)} className="quiet text-sm text-jh-red">Remove</button><button type="button" onClick={() => setRemoving(null)} className="quiet text-sm">Keep</button></span>
                : <button type="button" onClick={() => remove(f.id)} className="icon-btn" aria-label={`Remove follow-up logged ${fmtDate(f.date)}`} title="Remove this logged follow-up (added by mistake?)"><X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></button>}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

function ThreadList({ threads, empty, line, action, onAct, onOpen }: {
  threads: Thread[]; empty: { title: string; body: string }; line: (t: Thread) => React.ReactNode;
  action?: string | ((t: Thread) => string | undefined); onAct?: (t: Thread) => void; onOpen: (t: Thread) => void;
}) {
  if (threads.length === 0) return <div className="card p-6"><EmptyState title={empty.title} body={empty.body} /></div>;
  return (
    <section className="space-y-3">
      <SectionHeading count={threads.length}>People</SectionHeading>
      <ol className="rows">
        {threads.map((t) => {
          const label = typeof action === "function" ? action(t) : action;
          return (
            <li key={t.contact.id} className="row grid-cols-[minmax(0,1fr)_auto]">
              <button type="button" onClick={() => onOpen(t)} className="min-w-0 text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                <span className="block truncate font-display text-ui font-semibold text-jh-ink">{t.contact.name} <span className="font-body text-sm font-normal text-jh-mute">· {t.contact.company}</span></span>
                <span className="block truncate text-sm text-jh-mute">{line(t)}</span>
              </button>
              <span className="flex items-center gap-2">
                {label && onAct && <button type="button" onClick={() => onAct(t)} className="btn-secondary btn-sm">{label}</button>}
                <button type="button" onClick={() => onOpen(t)} className="icon-btn" aria-label={`Open ${t.contact.name}`}><ChevronRight className="h-4 w-4 text-jh-mute-2" aria-hidden /></button>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
