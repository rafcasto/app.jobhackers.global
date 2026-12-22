"use client";

import { useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import { CONTACT_TYPES, CONTACT_TYPE_LABEL, isExit, type ContactType } from "@/lib/pipeline/stages";
import type { Contact } from "@/lib/pipeline/types";

type ContactForm = { name: string; company: string; type: ContactType; title: string; linkedin: string; email: string; applicationId: string; notes: string };

/** `initial` prefills (a suggestion from the mail sync); `onSaved` gets the new contact's id before the sheet closes.
 *  `contact`: edit that saved person instead of adding one. Which roles they are on is not changed here. */
export default function ContactSheet({ pipeline, onClose, initial, onSaved, contact }: { pipeline: Pipeline; onClose: () => void; initial?: Partial<ContactForm>; contact?: Contact; onSaved?: (contactId: string, applicationId: string | null) => Promise<void> | void }) {
  const [f, setF] = useState<ContactForm>(contact
    ? { name: contact.name, company: contact.company, type: contact.type, title: contact.title ?? "", linkedin: contact.linkedin ?? "", email: contact.email ?? "", applicationId: "", notes: contact.notes ?? "" }
    : { name: "", company: "", type: "hiring-manager", title: "", linkedin: "", email: "", applicationId: "", notes: "", ...initial });
  const editing = !!contact;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apps = pipeline.applications.filter((a) => !isExit(a.state)).sort((a, b) => a.company.localeCompare(b.company));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      if (contact) {
        await patchDoc(paths.contact(pipeline.uid, contact.id), { name: f.name.trim(), company: f.company.trim(), type: f.type, title: f.title.trim(), linkedin: f.linkedin.trim(), email: f.email.trim(), notes: f.notes.trim() });
        await onSaved?.(contact.id, null);
        onClose();
        return;
      }
      const app = apps.find((a) => a.id === f.applicationId);
      const ref = await createDoc(paths.contacts(pipeline.uid), { name: f.name.trim(), company: (f.company || app?.company || "").trim(), type: f.type, title: f.title.trim(), linkedin: f.linkedin.trim(), email: f.email.trim(), applicationId: f.applicationId || null, applicationIds: f.applicationId ? [f.applicationId] : [], notes: "" });
      await onSaved?.(ref.id, f.applicationId || null);
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title={editing ? "Edit contact" : "Add contact"} eyebrow={editing ? contact.company : "Follow-ups"} onClose={onClose} dirty={!!f.name} footer={<SheetFooter primary={editing ? { label: "Save changes", form: "add-contact", busy, busyLabel: "Saving…" } : { label: "Add", form: "add-contact", busy, busyLabel: "Adding…" }} secondary={{ label: "Cancel", onClick: onClose }} />}>
      <form id="add-contact" onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="c-name">Name</label><input id="c-name" className="field h-11 py-0" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></div>
        {!editing && <div>
          <label className="label" htmlFor="c-app">Application</label>
          <select id="c-app" className="field h-11 py-0" value={f.applicationId} onChange={(e) => { const app = apps.find((a) => a.id === e.target.value); setF({ ...f, applicationId: e.target.value, company: app?.company ?? f.company }); }}>
            <option value="">None — a company contact</option>
            {apps.map((a) => <option key={a.id} value={a.id}>{a.company} — {a.role}</option>)}
          </select>
        </div>}
        <div><label className="label" htmlFor="c-company">Company</label><input id="c-company" className="field h-11 py-0" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} required /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="c-type">Who they are</label><select id="c-type" className="field h-11 py-0" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as ContactType })}>{CONTACT_TYPES.map((t) => <option key={t} value={t}>{CONTACT_TYPE_LABEL[t]}</option>)}</select></div>
          <div><label className="label" htmlFor="c-title">Title</label><input id="c-title" className="field h-11 py-0" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        </div>
        <div><label className="label" htmlFor="c-li">LinkedIn URL</label><input id="c-li" className="field h-11 py-0" type="url" value={f.linkedin} onChange={(e) => setF({ ...f, linkedin: e.target.value })} placeholder="https://linkedin.com/in/" /></div>
        <div><label className="label" htmlFor="c-email">Email</label><input id="c-email" className="field h-11 py-0" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        {editing && <div><label className="label" htmlFor="c-notes">Notes</label><textarea id="c-notes" className="field text-ui" rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Why them, what to mention, where you found them." /></div>}
        <p className="text-xs text-jh-mute">Third-party details stay in your account and never enter a prompt unless you draft a message to them.</p>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
