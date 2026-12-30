"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Sparkles } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, patchDoc, paths, useLiveCollection } from "@/lib/firestore/db";
import { domainOf } from "@/lib/mail/domains";
import { addressOf } from "@/lib/mail/mime";
import type { MailSuggestion } from "@/lib/mail/types";
import { contactAppIds, linkPatch } from "@/lib/pipeline/contacts";
import { appHref } from "@/lib/pipeline/routes";
import { isExit } from "@/lib/pipeline/stages";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Contact, Touch } from "@/lib/pipeline/types";
import { EmptyState, Mono, SectionHeading, fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { MAIL_TEXT } from "@/lib/text/mail";

// Follow-ups › Mail: every email the sync picked up or the member sent, grouped by the other side's domain — the
// company. Three jobs: pick the role for mail from a contact on several roles (lib/mail/attribute.ts couldn't tell),
// move any email to another role, and turn a hidden-market lead (a recruiter's cold note, lib/mail/match.ts `lead`)
// or any email into a tracked opportunity — the contact's email + the subject + the company, as a Hidden-market row.

type Group = { domain: string; company: string; apps: Application[]; touches: Touch[]; leads: MailSuggestion[]; last: string };

const touchDomain = (t: Touch) => t.domain || domainOf(addressOf(t.direction === "in" ? t.mail?.from : t.mail?.to?.split(",")[0])) || "";
/** "Re: Fwd: Senior PM opportunity at Acme" → "Senior PM opportunity at Acme". */
export const cleanSubject = (s: string) => s.replace(/^\s*((re|fwd?|aw|tr|sv)\s*:\s*)+/i, "").trim();

export default function MailView({ pipeline }: { pipeline: Pipeline }) {
  const tx = useText(MAIL_TEXT);
  const suggestions = useLiveCollection<MailSuggestion>(pipeline.uid, paths.mailSuggestions, "lastSeenAt");
  const leads = suggestions.data.filter((s) => s.status === "pending" && s.kind === "lead");
  const appById = useMemo(() => new Map(pipeline.applications.map((a) => [a.id, a])), [pipeline.applications]);
  const contactById = useMemo(() => new Map(pipeline.contacts.map((c) => [c.id, c])), [pipeline.contacts]);
  const mail = useMemo(() => pipeline.touches.filter((t) => t.channel === "Email" || t.mail), [pipeline.touches]);
  const unplaced = mail.filter((t) => t.needsApplication && !t.applicationId);
  const [tracking, setTracking] = useState<{ email: string; name: string; company: string; subject: string; lead?: MailSuggestion; touch?: Touch } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    const at = (d: string) => m.get(d) ?? (m.set(d, { domain: d, company: "", apps: [], touches: [], leads: [], last: "" }), m.get(d)!);
    for (const t of mail) {
      const g = at(touchDomain(t) || "(no domain)");
      g.touches.push(t);
      if (t.at > g.last) g.last = t.at;
      const app = t.applicationId ? appById.get(t.applicationId) : null;
      if (app && !g.apps.includes(app)) g.apps.push(app);
      g.company ||= app?.company || contactById.get(t.contactId)?.company || "";
    }
    for (const s of leads) {
      const g = at(s.domain || domainOf(s.email));
      g.leads.push(s);
      g.company ||= s.company;
      if (s.last.at > g.last) g.last = s.last.at;
    }
    for (const g of m.values()) g.touches.sort((a, b) => b.at.localeCompare(a.at) || (b.createdAt ?? 0) - (a.createdAt ?? 0));
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [mail, leads, appById, contactById]);

  async function move(t: Touch, applicationId: string) {
    if (!pipeline.uid || !applicationId) return;
    await patchDoc(paths.touch(pipeline.uid, t.id), { applicationId, needsApplication: false, matchReason: "manual" });
    // Moving mail to a role the contact isn't on yet links them to it.
    const c = contactById.get(t.contactId);
    if (c && !contactAppIds(c).includes(applicationId)) await patchDoc(paths.contact(pipeline.uid, c.id), linkPatch(c, applicationId));
  }
  const dismiss = (s: MailSuggestion) => { if (pipeline.uid) void patchDoc(paths.mailSuggestion(pipeline.uid, s.id), { status: "dismissed" }); };
  const toggle = (d: string) => setOpen((o) => { const n = new Set(o); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  const active = pipeline.applications.filter((a) => !isExit(a.state)).sort((a, b) => a.company.localeCompare(b.company));

  if (!groups.length && !unplaced.length) {
    return <div className="card p-6"><EmptyState title={tx("mail.no-mail-yet")} body={tx("mail.connect-gmail-and-press-check-replies")} action={<Link href="/settings#s-mail" className="btn-secondary btn-sm">{tx("mail.email-settings")}</Link>} /></div>;
  }

  return (
    <div className="space-y-8">
      {unplaced.length > 0 && (
        <section className="space-y-3" aria-label="Needs a role">
          <SectionHeading count={unplaced.length}>{tx("mail.which-role-is-this-about")}</SectionHeading>
          <p className="text-sm text-jh-mute">{tx("mail.these-people-are-on-more-than")}</p>
          <ol className="card divide-y divide-jh-line px-4">
            {unplaced.map((t) => {
              const c = contactById.get(t.contactId);
              const options = (c ? contactAppIds(c) : []).map((id) => appById.get(id)).filter((a): a is Application => !!a);
              return (
                <li key={t.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
                  <MailLine t={t} who={c?.name ?? ""} />
                  <select className="field h-9 py-0 text-sm" defaultValue="" onChange={(e) => move(t, e.target.value)} aria-label="Pick the role">
                    <option value="" disabled>{tx("mail.pick-the-role")}</option>
                    {(options.length ? options : active).map((a) => <option key={a.id} value={a.id}>{a.company} — {a.role}</option>)}
                  </select>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="space-y-3" aria-label="Mail by company">
        <SectionHeading count={groups.length}>{tx("mail.by-company")}</SectionHeading>
        <ol className="space-y-3">
          {groups.map((g) => {
            const isOpen = open.has(g.domain) || groups.length <= 3;
            return (
              <li key={g.domain} className="card">
                <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left" onClick={() => toggle(g.domain)} aria-expanded={isOpen}>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-ui font-semibold text-jh-ink">{g.company || g.domain}{g.leads.length > 0 && <span className="pill-neutral ml-2 align-middle"><Sparkles className="mr-1 inline h-3 w-3" strokeWidth={1.5} aria-hidden />{tx("mail.new-lead")}</span>}</span>
                    <span className="block truncate text-sm text-jh-mute">
                      <span className="font-mono">{g.domain}</span>
                      {g.apps.length ? <> · {g.apps.map((a) => a.role).join(", ")}</> : g.leads.length ? <>{" "}{tx("mail.not-on-your-pipeline")}</> : null}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 text-sm text-jh-mute"><Mono>{g.touches.length + g.leads.length}</Mono><Mono>{g.last ? fmtDate(g.last) : ""}</Mono><ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden /></span>
                </button>
                {isOpen && (
                  <ol className="divide-y divide-jh-line border-t border-jh-line px-4">
                    {g.leads.map((s) => (
                      <li key={s.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0">
                          <p className="truncate text-ui text-jh-ink">{s.last.subject || tx("mail.no-subject")}</p>
                          <p className="truncate text-sm text-jh-mute">from {s.name} · {s.email} · <Mono>{fmtDate(s.last.at)}</Mono>{s.count > 1 ? <> · <Mono>{s.count}</Mono> emails</> : null}</p>
                          {s.last.body && <p className="mt-1 line-clamp-2 max-w-prose text-sm text-jh-body">{s.last.body}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <button type="button" className="btn-primary btn-sm" onClick={() => setTracking({ email: s.email, name: s.name, company: s.company, subject: s.last.subject, lead: s })}>{tx("mail.track-as-opportunity")}</button>
                          <button type="button" className="quiet" onClick={() => dismiss(s)}>{tx("mail.not-relevant")}</button>
                        </div>
                      </li>
                    ))}
                    {g.touches.map((t) => {
                      const c = contactById.get(t.contactId);
                      const app = t.applicationId ? appById.get(t.applicationId) : null;
                      return (
                        <li key={t.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
                          <div className="min-w-0">
                            <MailLine t={t} who={c?.name ?? t.contactName ?? ""} />
                            <p className="text-xs text-jh-mute">{app ? <>On <Link href={appHref(app.id)} className="hover:underline">{app.company} — {app.role}</Link></> : tx("mail.not-on-a-role")}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <select className="field h-9 min-w-0 flex-1 py-0 text-sm" value={t.applicationId ?? ""} onChange={(e) => move(t, e.target.value)} aria-label="Move to a role">
                              <option value="" disabled>{tx("mail.move-to-a-role")}</option>
                              {active.map((a) => <option key={a.id} value={a.id}>{a.company} — {a.role}</option>)}
                            </select>
                            {!app && t.direction === "in" && <button type="button" className="btn-secondary btn-sm" onClick={() => setTracking({ email: addressOf(t.mail?.from), name: c?.name ?? "", company: c?.company || g.company, subject: t.mail?.subject ?? "", touch: t })}>{tx("mail.track")}</button>}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-jh-mute">{tx("mail.grouped-by-the-senders-or-recipients")}</p>
      </section>

      {tracking && <OpportunitySheet pipeline={pipeline} seed={tracking} onClose={() => setTracking(null)} />}
    </div>
  );
}

function MailLine({ t, who }: { t: Touch; who: string }) {
  const tx = useText(MAIL_TEXT);
  const Icon = t.direction === "in" ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] gap-2">
      <Icon className={`mt-1 h-4 w-4 ${t.direction === "in" ? "text-jh-ink" : "text-jh-mute"}`} strokeWidth={1.5} aria-label={t.direction === "in" ? "Received" : "Sent"} />
      <span className="min-w-0">
        <span className="block truncate text-ui text-jh-ink">{t.mail?.subject || tx("mail.no-subject")}</span>
        <span className="block truncate text-sm text-jh-mute">{t.direction === "in" ? "from" : "to"} {who || addressOf(t.direction === "in" ? t.mail?.from : t.mail?.to) || "—"} · <Mono>{fmtDate(t.at)}</Mono>{t.body ? <> · {t.body.slice(0, 140)}</> : null}</span>
      </span>
    </div>
  );
}

/** Contact email + subject + company → a Hidden-market application with that person on it, their mail moved onto it. */
function OpportunitySheet({ pipeline, seed, onClose }: { pipeline: Pipeline; seed: { email: string; name: string; company: string; subject: string; lead?: MailSuggestion; touch?: Touch }; onClose: () => void }) {
  const tx = useText(MAIL_TEXT);
  const [company, setCompany] = useState(seed.company);
  const [role, setRole] = useState(cleanSubject(seed.subject).slice(0, 120));
  const [name, setName] = useState(seed.name);
  const [target, setTarget] = useState<string>("new");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = pipeline.applications.filter((a) => !isExit(a.state)).sort((a, b) => a.company.localeCompare(b.company));
  const existing: Contact | undefined = pipeline.contacts.find((c) => c.email?.trim().toLowerCase() === seed.email.toLowerCase());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const uid = pipeline.uid;
    if (!uid) return;
    setBusy(true); setError(null);
    try {
      let appId = target;
      if (target === "new") {
        const today = pipeline.today;
        const ref = await createDoc(paths.applications(uid), {
          company: company.trim(), role: role.trim(), url: "", industry: "", source: "Email", market: "hidden",
          score: null, state: "discovered", stateAt: today, discoveredAt: today, appliedAt: null, discardReason: null,
          // eslint-disable-next-line react-hooks/purity -- runs on submit, not while rendering
          notes: `From an email by ${name.trim() || seed.email}: "${cleanSubject(seed.subject)}"`, updatedAt: Date.now(),
        });
        await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: "discovered", at: today, source: "web", note: "Tracked from an email" });
        appId = ref.id;
      }
      let contactId = existing?.id ?? "";
      if (existing) await patchDoc(paths.contact(uid, existing.id), linkPatch(existing, appId));
      else {
        const ref = await createDoc(paths.contacts(uid), { name: name.trim() || seed.email.split("@")[0], company: company.trim(), type: "recruiter", title: "", linkedin: "", email: seed.email, applicationId: appId, applicationIds: [appId], notes: "Added from your mailbox." });
        contactId = ref.id;
      }
      if (seed.touch) await patchDoc(paths.touch(uid, seed.touch.id), { applicationId: appId, contactId: seed.touch.contactId || contactId, needsApplication: false, matchReason: "manual" });
      if (seed.lead) {
        const l = seed.lead.last;
        await createDoc(paths.touches(uid), {
          contactId, applicationId: appId, direction: "in", kind: "reply", at: l.at, body: l.body, replyType: null, channel: "Email",
          mail: { provider: l.provider, messageId: l.messageId, threadId: l.threadId, rfcId: l.rfcId, subject: l.subject, from: seed.lead.name ? `${seed.lead.name} <${seed.email}>` : seed.email, to: null },
          domain: seed.lead.domain || domainOf(seed.email) || null, matchReason: "manual", needsApplication: false,
        });
        await patchDoc(paths.mailSuggestion(uid, seed.lead.id), { status: "saved", contactId, applicationId: appId });
      }
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title={tx("mail.track-as-opportunity")} eyebrow="Hidden market" onClose={onClose} dirty={busy}
      footer={<SheetFooter primary={{ label: target === "new" ? tx("mail.track-it") : tx("mail.add-to-role"), form: "track-opp", busy, busyLabel: tx("mail.saving") }} secondary={{ label: tx("mail.cancel"), onClick: onClose }} />}>
      <form id="track-opp" onSubmit={save} className="space-y-4">
        <div>
          <label className="label" htmlFor="op-target">{tx("mail.where-it-goes")}</label>
          <select id="op-target" className="field h-11 py-0" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="new">{tx("mail.a-new-role-on-the-hidden")}</option>
            {active.map((a) => <option key={a.id} value={a.id}>{a.company} — {a.role}</option>)}
          </select>
        </div>
        {target === "new" && <>
          <div><label className="label" htmlFor="op-company">{tx("mail.company")}</label><input id="op-company" className="field h-11 py-0" value={company} onChange={(e) => setCompany(e.target.value)} required /></div>
          <div><label className="label" htmlFor="op-role">{tx("mail.role")}</label><input id="op-role" className="field h-11 py-0" value={role} onChange={(e) => setRole(e.target.value)} required /><p className="mt-1 text-xs text-jh-mute">{tx("mail.from-the-subject-rename-it-to")}</p></div>
        </>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="op-name">{tx("mail.contact")}</label><input id="op-name" className="field h-11 py-0" value={name} onChange={(e) => setName(e.target.value)} disabled={!!existing} /></div>
          <div><span className="label">{tx("mail.email")}</span><p className="flex h-11 items-center truncate font-mono text-sm text-jh-ink">{seed.email}</p></div>
        </div>
        {existing && <p className="text-xs text-jh-mute">{tx("mail.is-already-a-contact-theyll-be", { name: existing.name })}</p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
