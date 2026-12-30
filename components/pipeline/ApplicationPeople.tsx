"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Link2, Paperclip, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { patchDoc, paths } from "@/lib/firestore/db";
import { syncMailReplies } from "@/lib/mail/client";
import { contactAppIds, linkPatch, onApplication, unlinkPatch } from "@/lib/pipeline/contacts";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Contact, Touch } from "@/lib/pipeline/types";
import ContactSheet from "./ContactSheet";
import { Mono, SectionHeading, fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { BOARD_TEXT } from "@/lib/text/board";

// The people on one application and the mail about it. A contact can be on several applications (a recruiter with two
// roles); this page shows only the mail the sync placed on this one (lib/mail/attribute.ts) — or that the member moved here.

/** Contacts on the application, with Link existing · Add new · take off. `rowAction`: what a caller offers on each
 *  person (People research: a link to Outreach). `editable`: each person can be opened and corrected in place.
 *  `title` and `empty` reword the section where it sits. */
export function ApplicationContacts({ app, pipeline, title = "People", empty = "No one linked yet. Link the recruiter or hiring manager to send email from the Kit and see their mail here.", rowAction, editable = false }: { app: Application; pipeline: Pipeline; title?: string; empty?: string; rowAction?: (c: Contact) => ReactNode; editable?: boolean }) {
  const tx = useText(BOARD_TEXT);
  const contacts = useMemo(() => pipeline.contacts.filter((c) => onApplication(c, app.id)).sort((a, b) => a.name.localeCompare(b.name)), [pipeline.contacts, app.id]);
  const [linking, setLinking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const editing = editId ? contacts.find((c) => c.id === editId) ?? null : null;

  async function unlink(c: Contact) {
    if (!pipeline.uid) return;
    if (removing !== c.id) { setRemoving(c.id); return; }
    await patchDoc(paths.contact(pipeline.uid, c.id), unlinkPatch(c, app.id));
    setRemoving(null);
  }

  return (
    <section className="space-y-3" aria-label="Contacts">
      <SectionHeading count={contacts.length || undefined} right={
        <span className="flex items-center gap-1">
          <button type="button" className="btn-secondary btn-sm" onClick={() => setLinking(true)}><Link2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("board.people.link-contact")}</button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden />{" "}{tx("board.people.new")}</button>
        </span>
      }>{title}</SectionHeading>
      {contacts.length === 0 ? (
        <p className="max-w-prose text-sm text-jh-mute">{empty}</p>
      ) : (
        <ul className="rows">
          {contacts.map((c) => {
            const others = contactAppIds(c).filter((id) => id !== app.id).length;
            return (
              <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto] items-center">
                <span className="min-w-0">
                  <span className="block truncate font-display text-ui font-semibold text-jh-ink">{c.name}</span>
                  <span className="block truncate text-sm text-jh-mute">{[c.title, c.email || "no email", editable && !c.linkedin ? "no LinkedIn" : ""].filter(Boolean).join(" · ")}{others ? ` · on ${others} other role${others === 1 ? "" : "s"}` : ""}</span>
                </span>
                <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                  {rowAction?.(c)}
                  <span className="pill-neutral">{CONTACT_TYPE_LABEL[c.type]}</span>
                  {editable && <button type="button" className="icon-btn" onClick={() => setEditId(c.id)} aria-label={`Edit ${c.name}`} title={tx("board.people.edit-details")}><Pencil className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>}
                  {removing === c.id
                    ? <button type="button" className="quiet text-jh-red" onClick={() => unlink(c)} onBlur={() => setRemoving(null)}>{tx("board.people.take-off-this-role")}</button>
                    : <button type="button" className="icon-btn" onClick={() => unlink(c)} aria-label={`Take ${c.name} off this application`}><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {linking && <LinkContactSheet app={app} pipeline={pipeline} onClose={() => setLinking(false)} onAddNew={() => { setLinking(false); setAdding(true); }} />}
      {adding && <ContactSheet pipeline={pipeline} onClose={() => setAdding(false)} initial={{ applicationId: app.id, company: app.company, type: "recruiter" }} />}
      {editing && <ContactSheet key={editing.id} pipeline={pipeline} contact={editing} onClose={() => setEditId(null)} />}
    </section>
  );
}

/** Pick saved contacts to put on this application. */
export function LinkContactSheet({ app, pipeline, onClose, onAddNew, onLinked }: { app: Application; pipeline: Pipeline; onClose: () => void; onAddNew: () => void; onLinked?: (contactId: string) => void }) {
  const tx = useText(BOARD_TEXT);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const companyFirst = app.company.toLowerCase();
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return pipeline.contacts
      .filter((c) => !onApplication(c, app.id))
      .filter((c) => !needle || `${c.name} ${c.company} ${c.email ?? ""} ${c.title ?? ""}`.toLowerCase().includes(needle))
      // Same company first — the likeliest people.
      .sort((a, b) => Number(b.company.toLowerCase() === companyFirst) - Number(a.company.toLowerCase() === companyFirst) || a.name.localeCompare(b.name));
  }, [pipeline.contacts, app.id, q, companyFirst]);

  async function link(c: Contact) {
    if (!pipeline.uid) return;
    setBusy(c.id); setError(null);
    try { await patchDoc(paths.contact(pipeline.uid, c.id), linkPatch(c, app.id)); onLinked?.(c.id); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't link."); setBusy(null); }
  }

  return (
    <Sheet title={tx("board.people.link-a-contact")} eyebrow={`${app.company} — ${app.role}`} onClose={onClose}
      footer={<SheetFooter primary={{ label: tx("board.people.new-contact"), onClick: onAddNew }} secondary={{ label: tx("board.people.cancel"), onClick: onClose }} />}>
      <div className="space-y-4">
        <input className="field h-11 py-0" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("board.people.search-name-company-or-email")} aria-label="Search contacts" autoFocus />
        {list.length === 0 ? <p className="text-sm text-jh-mute">{pipeline.contacts.length ? tx("board.people.no-one-else-matches-add-them") : tx("board.people.no-contacts-saved-yet-add-them")}</p> : (
          <ul className="rows">
            {list.map((c) => (
              <li key={c.id} className="row grid-cols-[minmax(0,1fr)_auto] items-center">
                <span className="min-w-0">
                  <span className="block truncate font-display text-ui font-semibold text-jh-ink">{c.name}</span>
                  <span className="block truncate text-sm text-jh-mute">{[c.company, c.email].filter(Boolean).join(" · ")}</span>
                </span>
                <button type="button" className="btn-secondary btn-sm" disabled={!!busy} onClick={() => link(c)}>{busy === c.id ? tx("board.people.linking") : tx("board.people.link")}</button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-jh-mute">{tx("board.people.a-contact-can-be-on-more")}</p>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}

/** Mail and logged messages about this application only, newest first. */
export function ApplicationComms({ app, pipeline }: { app: Application; pipeline: Pipeline }) {
  const tx = useText(BOARD_TEXT);
  const touches = useMemo(() => pipeline.touches.filter((t) => t.applicationId === app.id)
    .sort((a, b) => b.at.localeCompare(a.at) || (b.createdAt ?? 0) - (a.createdAt ?? 0)), [pipeline.touches, app.id]);
  const byId = useMemo(() => new Map(pipeline.contacts.map((c) => [c.id, c])), [pipeline.contacts]);
  const [open, setOpen] = useState<string | null>(null);
  const withEmail = pipeline.contacts.filter((c) => onApplication(c, app.id) && c.email?.includes("@"));
  const [fetching, setFetching] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  async function fetchMail() {
    if (!pipeline.user || !withEmail.length) return;
    setFetching(true); setNote(null);
    try {
      const r = await syncMailReplies(pipeline.user, withEmail.map((c) => c.id));
      setNote(r.errors.length ? r.errors.join(" · ") : r.found + r.logged ? `${r.found + r.logged} new email${r.found + r.logged === 1 ? "" : "s"} found.` : "Nothing new.");
    } catch (e) { setNote(e instanceof Error ? e.message : "Couldn't fetch mail."); }
    finally { setFetching(false); }
  }
  return (
    <section className="space-y-3" aria-label="Comms">
      <SectionHeading count={touches.length || undefined} right={withEmail.length ? <button type="button" className="btn-secondary btn-sm" onClick={fetchMail} disabled={fetching} title={tx("board.people.search-your-mailbox-for", { list: withEmail.map((c) => c.email).join(", ") })}><RefreshCw className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} strokeWidth={1.5} aria-hidden /> {fetching ? tx("board.people.fetching") : tx("board.people.fetch-mail")}</button> : undefined}>{tx("board.people.comms")}</SectionHeading>
      {note && <p role="status" className="text-sm text-jh-mute">{note}</p>}
      {touches.length === 0 ? <p className="text-sm text-jh-mute">{tx("board.people.no-messages-on-this-role-yet")}</p> : (
        <ol className="rows">
          {touches.map((t) => <CommRow key={t.id} t={t} who={byId.get(t.contactId)?.name ?? t.contactName ?? ""} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />)}
        </ol>
      )}
    </section>
  );
}

function CommRow({ t, who, open, onToggle }: { t: Touch; who: string; open: boolean; onToggle: () => void }) {
  const tx = useText(BOARD_TEXT);
  const Icon = t.direction === "in" ? ArrowDownLeft : ArrowUpRight;
  const subject = t.mail?.subject || (t.kind === "reply" ? "Reply" : t.kind === "thankyou" ? "Thank-you" : t.kind === "outreach" ? "Outreach" : "Follow-up");
  return (
    <li className="py-2">
      <button type="button" onClick={onToggle} aria-expanded={open} className="grid w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-3 text-left">
        <Icon className={`mt-1 h-4 w-4 ${t.direction === "in" ? "text-jh-ink" : "text-jh-mute"}`} strokeWidth={1.5} aria-label={t.direction === "in" ? "Received" : "Sent"} />
        <span className="min-w-0">
          <span className="block truncate text-ui text-jh-ink">{subject}</span>
          <span className="block truncate text-sm text-jh-mute">
            {t.direction === "in" ? "from" : "to"} {who || "—"}{t.domain ? ` · ${t.domain}` : ""}{t.channel && t.channel !== "Email" ? ` · ${t.channel}` : ""}
            {t.attachments?.length ? <> · <Paperclip className="inline h-3 w-3" strokeWidth={1.5} aria-hidden /> {t.attachments.length}</> : null}
            {t.direction === "in" && t.mail && !t.replyType ? <span className="text-jh-red">{" "}{tx("board.people.to-classify")}</span> : null}
          </span>
        </span>
        <Mono className="pt-0.5">{fmtDate(t.at)}</Mono>
      </button>
      {open && (
        <div className="ml-8 mt-2 space-y-2">
          {t.body ? <p className="max-w-prose whitespace-pre-wrap text-sm text-jh-body">{t.body}</p> : <p className="text-sm text-jh-mute">{tx("board.people.no-text-recorded")}</p>}
          {t.attachments?.length ? <p className="text-xs text-jh-mute">{tx("board.people.attached", { list: t.attachments.join(", ") })}</p> : null}
        </div>
      )}
    </li>
  );
}
