"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Inbox, Plus } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import Segmented from "@/components/shell/Segmented";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { Thread } from "@/lib/pipeline/cadence";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import ComposerSheet from "./ComposerSheet";
import ContactSheet from "./ContactSheet";
import ReplySheet from "./ReplySheet";
import SampleDataButton from "./SampleDataButton";

type Tab = "due" | "waiting" | "replied" | "contacts";

// Three questions the member actually has — who is silent, who wrote back, who should I write to —
// and the phonebook (docs/UX_RECOMMENDATION.md §4.2). Alarms are derived from the cadence, never stored.
export default function MessagingView() {
  const p = usePipeline();
  const [tab, setTab] = useState<Tab>("due");
  const [compose, setCompose] = useState<Thread | null>(null);
  const [reply, setReply] = useState<Thread | null>(null);
  const [adding, setAdding] = useState(false);

  const lists = useMemo(() => ({
    due: p.threads.filter((t) => t.status === "due").sort((a, b) => (b.silentDays ?? 0) - (a.silentDays ?? 0)),
    waiting: p.threads.filter((t) => t.status === "waiting").sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? "")),
    replied: p.threads.filter((t) => t.status === "replied"),
    contacts: [...p.threads].sort((a, b) => a.contact.company.localeCompare(b.contact.company) || a.contact.name.localeCompare(b.contact.name)),
  }), [p.threads]);
  const never = p.threads.filter((t) => t.status === "none");

  const tabs = [
    { key: "due" as Tab, label: "Due", badge: lists.due.length ? { n: lists.due.length, tone: "alert" as const } : undefined },
    { key: "waiting" as Tab, label: "Waiting", badge: lists.waiting.length ? { n: lists.waiting.length } : undefined },
    { key: "replied" as Tab, label: "Replied", badge: lists.replied.length ? { n: lists.replied.length } : undefined },
    { key: "contacts" as Tab, label: "Contacts", badge: p.contacts.length ? { n: p.contacts.length } : undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="JobHacking" title="Messaging" intro="Find the person who matters, say one true thing, follow up when they go quiet. Drafts only — you press send."
        actions={<>
          <button type="button" onClick={() => setReply(lists.replied[0] ?? p.threads[0] ?? null)} disabled={p.threads.length === 0} className="btn-secondary btn-sm"><Inbox className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Paste a reply</button>
          <button type="button" onClick={() => setAdding(true)} className="btn-primary btn-sm"><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Add contact</button>
        </>} />

      <Segmented items={tabs} value={tab} onChange={setTab} fill label="Messaging lists" />

      {p.loading ? <p className="text-jh-mute animate-pulse">Loading…</p> : p.contacts.length === 0 ? (
        <div className="card p-5"><EmptyState title="No one in the phonebook yet" body="Add the hiring manager, recruiter or peer behind an application. The cadence does the rest." action={<><button type="button" onClick={() => setAdding(true)} className="btn-secondary btn-sm">Add contact</button><SampleDataButton /></>} /></div>
      ) : (
        <>
          {tab === "due" && <ThreadList threads={lists.due} empty={{ title: "Nothing due", body: "Every follow-up is either sent or not yet owed. Go live your life." }} line={(t) => <>silent <Mono className="text-jh-ink">{t.silentDays} d</Mono> · {t.position}</>} action="Draft" onAct={setCompose} onOpen={setCompose} />}
          {tab === "waiting" && <ThreadList threads={lists.waiting} empty={{ title: "Nothing in flight", body: "Write to someone from the Contacts tab and it lands here." }} line={(t) => <>sent {fmtDate(t.lastOut!.at)} · due <Mono className="text-jh-ink">{fmtDate(t.dueOn!)}</Mono> · {t.position}</>} onOpen={setCompose} />}
          {tab === "replied" && <ThreadList threads={lists.replied} empty={{ title: "No replies to answer", body: "When someone writes back, paste it here and the coach will classify it." }} line={(t) => <>replied {fmtDate(t.lastIn!.at)}{t.lastIn?.replyType && <> · <span className="pill-neutral">{t.lastIn.replyType}</span></>}</>} action="Answer" onAct={setCompose} onOpen={setReply} />}
          {tab === "contacts" && (
            <div className="space-y-8">
              <ThreadList threads={lists.contacts} empty={{ title: "No contacts", body: "" }} line={(t) => <>{t.contact.title}{t.contact.title && " · "}{CONTACT_TYPE_LABEL[t.contact.type]}{t.touches.length ? <> · <Mono>{t.touches.length}</Mono> touches</> : null}</>} action={(t) => (t.status === "none" ? "Write" : undefined)} onAct={setCompose} onOpen={setCompose} />
              {never.length > 0 && tab === "contacts" && <p className="text-xs text-jh-mute">{never.length} contact{never.length === 1 ? "" : "s"} you haven't written to yet.</p>}
            </div>
          )}
        </>
      )}

      {compose && <ComposerSheet thread={compose} pipeline={p} onClose={() => setCompose(null)} />}
      {reply && <ReplySheet thread={reply} pipeline={p} onClose={() => setReply(null)} />}
      {adding && <ContactSheet pipeline={p} onClose={() => setAdding(false)} />}
    </div>
  );
}

function ThreadList({ threads, empty, line, action, onAct, onOpen }: {
  threads: Thread[]; empty: { title: string; body: string }; line: (t: Thread) => React.ReactNode;
  action?: string | ((t: Thread) => string | undefined); onAct?: (t: Thread) => void; onOpen: (t: Thread) => void;
}) {
  if (threads.length === 0) return <div className="card p-5"><EmptyState title={empty.title} body={empty.body} /></div>;
  return (
    <section className="space-y-3">
      <SectionHeading count={threads.length}>People</SectionHeading>
      <ol className="rows">
        {threads.map((t) => {
          const label = typeof action === "function" ? action(t) : action;
          return (
            <li key={t.contact.id} className="row grid-cols-[minmax(0,1fr)_auto]">
              <button type="button" onClick={() => onOpen(t)} className="min-w-0 text-left -mx-2 px-2 rounded-sm transition-colors duration-200 ease-out hover:bg-jh-mist/60">
                <span className="block truncate font-display text-[15px] font-semibold text-jh-ink">{t.contact.name} <span className="font-body text-sm font-normal text-jh-mute">· {t.contact.company}</span></span>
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
