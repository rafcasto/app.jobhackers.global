"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BellOff, CalendarClock, History, Inbox, Mail, MailOpen, PenLine, X } from "lucide-react";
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
import { CONTACT_TYPE_LABEL, REPLY_SUGGESTS } from "@/lib/pipeline/stages";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { Mono, StatePill, fmtDate } from "./shared";
import { Composer } from "./ComposerSheet";
import ContactSheet from "./ContactSheet";
import ReplySheet from "./ReplySheet";
import MailSuggestions from "./MailSuggestions";
import MailView from "./MailView";
import { LogFollowupSheet, PinNextDateSheet, RetireFollowupSheet } from "./FollowupSheets";
import { useText } from "@/components/text/TextProvider";
import { FOLLOWUPS_TEXT } from "@/lib/text/followups";

type Tab = "followups" | "replied" | "mail" | "contacts";
type Filter = "all" | "overdue" | "cold";

// career-ops' Follow-ups (web /followups, followup-cadence.mjs): one row per active application — Applied,
// Responded, Assessment, Interview — with its urgency, next date and logged follow-ups. Log one, pin the next
// date, or draft it to a contact. Replies (reply-watch) and Contacts (contacto) are the people behind them.
// Every date is derived from the cadence in Config, never stored.
export default function MessagingView() {
  const tx = useText(FOLLOWUPS_TEXT);
  const p = usePipeline();
  const [tab, setTab] = useState<Tab>("followups");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  // The composer opens in the page, under the row that asked for it (`at`), not in a panel over it.
  const [compose, setCompose] = useState<{ thread: Thread; at: string; auto: boolean } | null>(null);
  // What was left in a composer that closed, by contact — reopening the row brings it back.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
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
    { key: "followups" as Tab, label: tx("followups.due"), badge: due.length ? { n: due.length, tone: "alert" as const } : p.followups.length ? { n: p.followups.length } : undefined },
    { key: "replied" as Tab, label: tx("followups.replies"), badge: lists.replied.length ? { n: lists.replied.length } : undefined },
    { key: "mail" as Tab, label: tx("followups.mail"), badge: unplacedMail ? { n: unplacedMail, tone: "alert" as const } : undefined },
    { key: "contacts" as Tab, label: tx("followups.contacts"), badge: p.contacts.length ? { n: p.contacts.length } : undefined },
  ];
  const threadsOf = (e: FollowupEntry) => p.threads.filter((x) => e.contacts.some((c) => c.id === x.contact.id));
  /** Open the composer under `at`; the same button again closes it. `auto` starts the draft at once ("Draft nudge"). */
  const openCompose = (thread: Thread, at: string, auto = false) => setCompose((c) => (c?.at === at && c.thread.contact.id === thread.contact.id ? null : { thread, at, auto }));
  const closeCompose = () => {
    const at = compose?.at;
    setCompose(null);
    // Back to the button that opened it, so the keyboard doesn't lose its place.
    if (at) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-compose="${CSS.escape(at)}"]`)?.focus());
  };
  const stash = (id: string, text: string) => setDrafts((d) => ((d[id] ?? "") === text ? d : { ...d, [id]: text }));
  const composerAt = (at: string, others: Thread[] = [], className = "sm:pl-16") => {
    if (compose?.at !== at) return null;
    const { thread, auto } = compose;
    const id = thread.contact.id;
    return <Composer key={id} inline thread={thread} pipeline={p} autoDraft={auto} initialBody={drafts[id] ?? ""} onStash={(text) => stash(id, text)}
      others={others.filter((o) => o.contact.id !== id)} onSwitch={(t) => setCompose({ thread: t, at, auto })} onClose={closeCompose} className={className} />;
  };

  return (
    <div className="max-w-[960px] space-y-6">
      <PageHeader eyebrow={flowCrumb("followups")} title={tx("followups.follow-ups")} intro="After you submit: nudges, replies, people writing to you. A reply only suggests a status; you confirm it. Nothing sends until you press Send."
        actions={<>
          {linked.length > 0 && <button type="button" onClick={checkReplies} disabled={syncing} className="fl-btn" title={tx("followups.look-for-replies-in", { list: linked.map((a) => a.account.email).join(", ") })}>{syncing ? tx("followups.checking") : tx("followups.check-replies")}</button>}
          <MoreMenu buttonClassName="fl-btn" items={[
            { key: "reply", label: tx("followups.paste-a-reply"), icon: Inbox, disabled: p.threads.length === 0, onSelect: () => setReply(lists.replied[0] ?? p.threads[0] ?? null) },
            { key: "invite", label: tx("followups.paste-an-invite-or-rejection"), icon: MailOpen, onSelect: () => setInviteOpen(true) },
          ]} />
          <button type="button" onClick={() => setAdding(true)} className="fl-btn">{tx("followups.add-contact")}</button>
        </>} />

      {syncNote && <p role="status" className="text-xs text-jh-mute">{syncNote}</p>}
      {linked.length === 0 ? (
        <Link href="/settings#s-mail" className="card flex items-center gap-3 px-4 py-3 text-xs transition-colors duration-200 ease-out hover:bg-jh-mist">
          <Mail className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span><span className="font-display text-sm font-medium text-jh-ink">{tx("followups.connect-your-email")}</span> <span className="text-jh-mute">{tx("followups.send-follow-ups-from-your-own")}</span></span>
        </Link>
      ) : linked.some((a) => a.account.needsReconnect) && (
        <Link href="/settings#s-mail" className="card flex items-center gap-3 px-4 py-3 text-xs text-jh-red-deep hover:bg-jh-mist"><Mail className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("followups.needs-reconnecting-replies-arent-being-picked", { provider: linked.filter((a) => a.account.needsReconnect).map((a) => PROVIDER_LABEL[a.provider]).join(", ") })}</Link>
      )}

      {inviteOpen && <InvitePaste pipeline={p} defaultOpen />}

      {/* The mockup's underlined tabs: the page in view carries the red line. */}
      <div role="group" aria-label="Follow-up lists" className="flex gap-1 overflow-x-auto border-b border-jh-line">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)} aria-pressed={tab === t.key}
            className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 font-display text-sm font-medium transition-colors duration-200 ease-out ${tab === t.key ? "border-jh-red text-jh-ink" : "border-transparent text-jh-mute hover:text-jh-ink"}`}>
            {t.label}
            {t.badge && <span className={`font-mono text-xs tabular-nums ${t.badge.tone === "alert" ? "font-semibold text-jh-red-deep" : "text-jh-mute"}`}>{t.badge.n}</span>}
          </button>
        ))}
      </div>

      {p.loading ? <p className="animate-pulse text-sm text-jh-mute">{tx("followups.computing-cadence")}</p> : (
        <>
          {tab === "followups" && !p.followupsEnabled ? (
            <Empty title={tx("followups.follow-ups-are-off")} body={tx("followups.you-turned-follow-ups-off-in")} action={<Link href="/settings" className="fl-btn">{tx("followups.open-settings")}</Link>} />
          ) : tab === "followups" && (<>
            {/* Reply detected: threads waiting on the member. The reply only suggests a status; Classify confirms it. */}
            {lists.replied.length > 0 && (
              <section className="space-y-2" aria-label="Reply detected">
                <h2 className="text-base font-semibold leading-tight md:text-base">{tx("followups.reply-detected")}</h2>
                {lists.replied.slice(0, REPLIES_SHOWN).map((t) => <ReplyCard key={t.contact.id} thread={t} onClassify={() => setReply(t)} onAnswer={() => openCompose(t, `reply:${t.contact.id}`)} composeAt={`reply:${t.contact.id}`} composer={composerAt(`reply:${t.contact.id}`, [], "sm:pl-[68px]")} />)}
                {lists.replied.length > REPLIES_SHOWN && <button type="button" onClick={() => setTab("replied")} className="fl-link pl-0">{tx("followups.all-replies", { count: String(lists.replied.length) })}</button>}
              </section>
            )}
            {linked.length > 0 && <MailSuggestions pipeline={p} />}
            {p.followups.length === 0 && p.retiredFollowups.length === 0 ? (
            <Empty title={tx("followups.nobody-to-chase")} body={tx("followups.follow-ups-start-once-an-application")} action={<Link href="/pipeline?tab=tracked" className="fl-btn">{tx("followups.open-board")}</Link>} />
          ) : (
            <section className="space-y-3" aria-label="Waiting on a reply">
              <div className="flex items-baseline gap-2"><span className="fl-num">01</span><h2 className="text-base font-semibold leading-tight md:text-base">{tx("followups.waiting-on-a-reply")}</h2></div>
              <p className="!mt-1 text-sm text-jh-mute">{due.length ? <span className="text-jh-red-deep">{tx("followups.overdue-follow-ups")}{" "}<Mono>{due.length}</Mono></span> : tx("followups.follow-ups-done")} · <Mono>{p.followups.length}</Mono>{" "}{tx("followups.tracked")}{cold.length ? <> · <Mono>{cold.length}</Mono> cold</> : null}{p.retiredFollowups.length ? <> · <button type="button" className="underline underline-offset-2 hover:text-jh-ink" aria-expanded={showRetired} onClick={() => setShowRetired(!showRetired)}><Mono>{p.retiredFollowups.length}</Mono>{" "}{tx("followups.retired")}</button></> : null}</p>
              {showRetired && p.retiredFollowups.length > 0 && (
                <ol className="fl-tools" aria-label="Retired follow-ups">
                  {p.retiredFollowups.map((e) => (
                    <li key={e.application.id} className="fl-tool justify-between text-xs">
                      <span className="min-w-0 truncate"><Link href={appHref(e.application.id)} className="font-display text-sm font-medium text-jh-ink hover:underline">{e.application.company}</Link> <span className="text-jh-mute">{tx("followups.retired-2", { role: e.application.role, date: fmtDate(e.application.followupRetired?.setDate ?? "") })}{e.application.followupRetired?.note ? ` — ${e.application.followupRetired.note}` : ""}</span></span>
                      <button type="button" className="fl-btn" onClick={() => revive(e)}>{tx("followups.bring-back")}</button>
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Segmented<Filter> size="sm" label={tx("followups.filter-follow-ups")} value={filter} onChange={setFilter} items={[{ key: "all", label: tx("followups.all") }, { key: "overdue", label: tx("followups.overdue"), ...(due.length ? { badge: { n: due.length, tone: "alert" as const } } : {}) }, { key: "cold", label: tx("followups.cold") }]} />
                <input className="field h-8 max-w-xs flex-1 py-0 text-sm" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx("followups.search-company-or-role")} aria-label="Search company or role" />
              </div>
              {shown.length === 0 ? <Empty title={tx("followups.no-matches")} body={tx("followups.nothing-matches-this-filter")} /> : (
                <ol className="fl-tools">{shown.map((e) => {
                  const ts = threadsOf(e);
                  const at = `due:${e.application.id}`;
                  const open = compose?.at === at ? compose.thread : null;
                  return <FollowupRow key={e.application.id} entry={e} pipeline={p} onLog={() => setLogging(e)} onPin={() => setPinning(e)} onRetire={() => setRetiring(e)}
                    onDraft={ts.length ? () => openCompose(open ?? ts[0], at, true) : undefined} composeAt={at} composing={!!open} hasDraft={ts.some((t) => drafts[t.contact.id])} composer={composerAt(at, ts)} />;
                })}</ol>
              )}
              <p className="fl-foot">{tx("followups.your-cadence-first-follow-up-days", { first: String(p.cadence.applied_first), every: String(p.cadence.applied_subsequent), max: String(p.cadence.applied_max_followups), reply: String(p.cadence.responded_subsequent), thanks: String(p.cadence.interview_thankyou) })}{" "}<Link href="/settings" className="link text-xs">{tx("followups.change-the-cadence")}</Link></p>
            </section>
          )}
          </>)}
          {tab === "replied" && <ThreadList threads={lists.replied} empty={{ title: tx("followups.no-replies-to-answer"), body: linked.length ? tx("followups.mail-from-your-contacts-shows-up") : tx("followups.when-someone-writes-back-paste-it") }} line={(t) => <>{tx("followups.replied", { date: fmtDate(t.lastIn!.at) })}{t.lastIn?.mail && <> · {PROVIDER_LABEL[t.lastIn.mail.provider]}</>}{t.lastIn?.replyType ? <>{" "}{tx("followups.reads-as", { type: t.lastIn.replyType })}</> : t.lastIn?.mail ? <> · <span className="text-jh-red-deep">{tx("followups.to-classify")}</span></> : null}{t.lastIn?.body && <span className="block truncate">{t.lastIn.body}</span>}</>} action={(t) => (t.lastIn?.mail && !t.lastIn.replyType ? "Classify" : "Answer")} onAct={(t) => (t.lastIn?.mail && !t.lastIn.replyType ? setReply(t) : openCompose(t, `replied:${t.contact.id}`))} onOpen={setReply} composeAt={(t) => `replied:${t.contact.id}`} composer={(t) => composerAt(`replied:${t.contact.id}`)} />}
          {tab === "mail" && <MailView pipeline={p} />}
          {tab === "contacts" && <WarmIntros pipeline={p} />}
          {tab === "contacts" && (p.contacts.length === 0 ? (
            <Empty title={tx("followups.no-contacts-yet")} body={tx("followups.add-the-hiring-manager-recruiter-or")} action={<button type="button" onClick={() => setAdding(true)} className="fl-btn-primary">{tx("followups.add-contact")}</button>} />
          ) : (
            <div className="space-y-8">
              <ThreadList threads={lists.contacts} empty={{ title: tx("followups.no-contacts-yet"), body: "" }} line={(t) => <>{t.contact.title}{t.contact.title && " · "}{CONTACT_TYPE_LABEL[t.contact.type]}{t.application ? <> · {t.application.company} — {t.application.role}</> : null}{t.touches.length ? <> · <Mono>{t.touches.length}</Mono>{" "}{tx("followups.touches")}</> : null}</>} action={(t) => (t.status === "none" ? "Write" : undefined)} onAct={(t) => openCompose(t, `contact:${t.contact.id}`)} onOpen={(t) => openCompose(t, `contact:${t.contact.id}`)} composeAt={(t) => `contact:${t.contact.id}`} composer={(t) => composerAt(`contact:${t.contact.id}`)} />
              {never.length > 0 && <p className="text-xs text-jh-mute">{never.length} contact{never.length === 1 ? "" : "s"}{" "}{tx("followups.you-havent-written-to-yet")}</p>}
            </div>
          ))}
        </>
      )}

      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
      {adding && <ContactSheet pipeline={p} onClose={() => setAdding(false)} />}
      {logging && <LogFollowupSheet entry={logging} pipeline={p} onClose={() => setLogging(null)} />}
      {pinning && <PinNextDateSheet entry={pinning} pipeline={p} onClose={() => setPinning(null)} />}
      {retiring && <RetireFollowupSheet entry={retiring} pipeline={p} onClose={() => setRetiring(null)} />}
    </div>
  );
}

const REPLIES_SHOWN = 3;

/** The mockup's empty state: dashed, centred, one action. */
function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="fl-empty">
      <p className="font-display text-sm font-semibold text-jh-ink">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-xs">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** A reply waiting on the member, as the mockup's "Reply detected" card: who, what they said, the status it suggests. */
function ReplyCard({ thread: t, onClassify, onAnswer, composeAt, composer }: { thread: Thread; onClassify: () => void; onAnswer: () => void; composeAt: string; composer?: React.ReactNode }) {
  const tx = useText(FOLLOWUPS_TEXT);
  const app = t.application;
  const type = t.lastIn?.replyType ?? null;
  const toClassify = !!t.lastIn?.mail && !type;
  // What reply-watch suggests for the status (REPLY_SUGGESTS); the member confirms it in the reply sheet.
  const suggested = type ? REPLY_SUGGESTS[type] : null;
  return (
    <div className="card overflow-hidden">
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <CompanyLogo name={t.contact.company} size={40} className="self-start sm:self-center" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-semibold leading-tight text-jh-ink">{app ? `${app.company} · ${app.role}` : `${t.contact.name} · ${t.contact.company}`}</p>
        <p className="mt-0.5 truncate text-xs text-jh-mute">{t.lastIn?.body ? <>&ldquo;{t.lastIn.body}&rdquo; · </> : null}{app ? `${t.contact.name} · ` : ""}{t.lastIn ? tx("followups.replied", { date: fmtDate(t.lastIn.at) }) : ""}{type ? ` ${tx("followups.reads-as-2", { type })}` : toClassify ? ` ${tx("followups.to-classify-2")}` : ""}</p>
        {app && <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-jh-mute"><StatePill state={app.state} />{suggested && suggested !== app.state && <>→ <StatePill state={suggested} /></>}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {toClassify ? <button type="button" onClick={onClassify} className="fl-btn-primary">{tx("followups.classify")}</button>
          : <><button type="button" onClick={onClassify} className="fl-link">{tx("followups.open")}</button><button type="button" onClick={onAnswer} data-compose={composeAt} aria-expanded={!!composer} className={composer ? "fl-btn" : "fl-btn-primary"}>{composer ? tx("followups.close-answer") : tx("followups.answer")}</button></>}
      </div>
    </div>
    {composer}
    </div>
  );
}

/** One application's follow-up row, as the mockup's "Waiting on a reply" row: logo · company and role over "applied N d ago" ·
 *  one button (Draft nudge with a contact, else Log). Pin, stop and the history sit in the row's More menu. */
function FollowupRow({ entry: e, pipeline, onLog, onPin, onRetire, onDraft, composeAt, composing, hasDraft, composer }: { entry: FollowupEntry; pipeline: Pipeline; onLog: () => void; onPin: () => void; onRetire: () => void; onDraft?: () => void; composeAt: string; composing: boolean; hasDraft: boolean; composer?: React.ReactNode }) {
  const tx = useText(FOLLOWUPS_TEXT);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const a = e.application;
  const hot = e.urgency === "urgent" || e.urgency === "overdue";
  async function remove(id: string) {
    if (!pipeline.uid) return;
    if (removing !== id) { setRemoving(id); return; }
    await removeDoc(paths.touch(pipeline.uid, id)); setRemoving(null);
  }
  return (
    <li className="border-t border-jh-line first:border-t-0">
      <div className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap">
        <CompanyLogo name={a.company} size={32} />
        <div className="min-w-0 flex-1">
          <Link href={appHref(a.id)} className="block truncate font-display text-sm font-medium leading-tight text-jh-ink hover:underline">{a.company} · {a.role}</Link>
          <p className="mt-0.5 truncate text-xs text-jh-mute">
            {tx("followups.applied")}{" "}<Mono>{e.daysSinceApplication}</Mono>{" "}{tx("followups.days-ago")}
            {" · "}{e.followupCount === 0 ? tx("followups.no-follow-ups-yet") : <><Mono>{e.followupCount}</Mono> follow-up{e.followupCount === 1 ? "" : "s"}, last <Mono>{e.daysSinceLastFollowup} d</Mono> ago</>}
            {typeof a.score === "number" ? <> · <Mono>{a.score.toFixed(1)}</Mono></> : null}
          </p>
          <p className="mt-0.5 truncate text-xs text-jh-mute">
            {e.nextFollowupDate ? <>Next <Mono className="text-jh-ink">{fmtDate(e.nextFollowupDate)}</Mono>{e.daysUntilNext !== null && <> ({e.daysUntilNext < 0 ? tx("followups.d-overdue", { days: String(-e.daysUntilNext) }) : e.daysUntilNext === 0 ? "today" : `in ${e.daysUntilNext} d`})</>}{e.nextOverride && <span title={tx("followups.pinned-to-this-date-cleared-when")}>{" "}{tx("followups.pinned")}</span>}</> : tx("followups.no-next-date")}
            {e.contacts.length > 0 && <>{" "}{tx("followups.suggested-contacts", { list: e.contacts.map((c) => c.name).join(", ") })}</>}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <StatePill state={a.state} />
          <span className={`fl-verdict ${hot ? "fl-tone-red" : "bg-jh-mist text-jh-mute"}`}>{URGENCY_LABEL[e.urgency]}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {onDraft ? <button type="button" onClick={onDraft} data-compose={composeAt} aria-expanded={composing} className="fl-btn">{composing ? tx("followups.close-draft") : hasDraft ? tx("followups.continue-draft") : tx("followups.draft-nudge")}</button>
            : <button type="button" onClick={onLog} className="fl-btn" aria-label={`Log follow-up for ${a.company}`}>{tx("followups.log-follow-up")}</button>}
          <MoreMenu iconOnly label={tx("followups.more-for", { company: a.company })} items={[
            ...(onDraft ? [{ key: "log", label: tx("followups.log-a-follow-up"), icon: PenLine, onSelect: onLog }] : []),
            { key: "pin", label: tx("followups.pin-the-next-follow-up-date"), icon: CalendarClock, onSelect: onPin },
            ...(e.followupCount > 0 ? [{ key: "history", label: open ? tx("followups.hide-follow-up-history") : tx("followups.show-follow-up-history"), icon: History, onSelect: () => setOpen(!open) }] : []),
            { key: "retire", label: tx("followups.stop-following-up"), icon: BellOff, onSelect: onRetire },
          ]} />
        </span>
      </div>
      {open && (
        <ol className="ml-12 mt-2 space-y-1 border-l border-jh-line pl-3" aria-label={`Follow-up history for ${a.company}`}>
          {e.followups.map((f) => (
            <li key={f.id} className="flex items-start justify-between gap-2 text-xs">
              <span className="min-w-0"><Mono>{fmtDate(f.date)}</Mono> · {f.channel}{f.contact ? ` · ${f.contact}` : ""}{f.notes ? <span className="block truncate text-jh-mute">{f.notes}</span> : null}</span>
              {removing === f.id
                ? <span className="flex items-center gap-1"><button type="button" onClick={() => remove(f.id)} className="fl-link py-0 !text-jh-red-deep">{tx("followups.remove")}</button><button type="button" onClick={() => setRemoving(null)} className="fl-link py-0">{tx("followups.keep")}</button></span>
                : <button type="button" onClick={() => remove(f.id)} className="icon-btn icon-btn-tight" aria-label={`Remove follow-up logged ${fmtDate(f.date)}`} title={tx("followups.remove-this-logged-follow-up-added")}><X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden /></button>}
            </li>
          ))}
        </ol>
      )}
      </div>
      {composer}
    </li>
  );
}

function ThreadList({ threads, empty, line, action, onAct, onOpen, composeAt, composer }: {
  threads: Thread[]; empty: { title: string; body: string }; line: (t: Thread) => React.ReactNode;
  action?: string | ((t: Thread) => string | undefined); onAct?: (t: Thread) => void; onOpen: (t: Thread) => void;
  /** The key the row's composer opens under, and the composer itself when it is open there. */
  composeAt?: (t: Thread) => string; composer?: (t: Thread) => React.ReactNode;
}) {
  const tx = useText(FOLLOWUPS_TEXT);
  if (threads.length === 0) return <Empty title={empty.title} body={empty.body} />;
  return (
    <section className="space-y-2">
      <p className="fl-eyebrow">{tx("followups.people", { count: String(threads.length) })}</p>
      <ol className="fl-tools">
        {threads.map((t) => {
          const label = typeof action === "function" ? action(t) : action;
          return (
            <li key={t.contact.id} className="border-t border-jh-line first:border-t-0">
              <div className="flex items-center gap-4 px-4 py-3">
              <CompanyLogo name={t.contact.company} size={32} />
              <button type="button" onClick={() => onOpen(t)} className="min-w-0 flex-1 rounded-sm text-left">
                <span className="block truncate font-display text-sm font-medium leading-tight text-jh-ink">{t.contact.name} <span className="font-body text-xs font-normal text-jh-mute">· {t.contact.company}</span></span>
                <span className="mt-0.5 block truncate text-xs text-jh-mute">{line(t)}</span>
              </button>
              {label && onAct && <button type="button" onClick={() => onAct(t)} data-compose={composeAt?.(t)} className="fl-btn">{label}</button>}
              <button type="button" onClick={() => onOpen(t)} data-compose={label && onAct ? undefined : composeAt?.(t)} className="fl-link" aria-label={`Open ${t.contact.name}`}>{tx("followups.open-2")}</button>
              </div>
              {composer?.(t)}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
