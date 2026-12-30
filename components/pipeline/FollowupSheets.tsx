"use client";

import { useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import { addDays } from "@/lib/pipeline/cadence";
import type { FollowupEntry } from "@/lib/pipeline/followups";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Touch } from "@/lib/pipeline/types";
import { fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { MAIL_TEXT } from "@/lib/text/mail";

const CHANNELS: NonNullable<Touch["channel"]>[] = ["Email", "LinkedIn", "Phone", "Other"];

// career-ops' log-dialog: one row in data/follow-ups.md — date, channel, contact, notes — here an outbound
// touch on the application, so it counts towards the cadence like a sent draft does.
export function LogFollowupSheet({ entry, pipeline, onClose }: { entry: FollowupEntry; pipeline: Pipeline; onClose: () => void }) {
  const tx = useText(MAIL_TEXT);
  const app = entry.application;
  const first = entry.contacts[0];
  const [f, setF] = useState({ date: pipeline.today, channel: (first?.email ? "Email" : first?.linkedin ? "LinkedIn" : "Email") as NonNullable<Touch["channel"]>, contactId: first?.id ?? "", contactName: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try {
      const contact = entry.contacts.find((c) => c.id === f.contactId);
      const kind: Touch["kind"] = app.state === "interview" && entry.followupCount === 0 ? "thankyou" : "followup";
      await createDoc(paths.touches(pipeline.uid), { contactId: contact?.id ?? "", contactName: contact?.name ?? f.contactName.trim(), applicationId: app.id, direction: "out", kind, channel: f.channel, at: f.date, body: f.notes.trim() });
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not log the follow-up."); setBusy(false); }
  }

  return (
    <Sheet title={tx("mail.log.log-follow-up")} eyebrow={`${app.company} — ${app.role}`} onClose={onClose} dirty={!!f.notes || !!f.contactName}
      footer={<SheetFooter primary={{ label: tx("mail.log.log-follow-up"), form: "log-followup", busy, busyLabel: tx("mail.log.logging") }} secondary={{ label: tx("mail.log.cancel"), onClick: onClose }} />}>
      <form id="log-followup" onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="fu-date">{tx("mail.log.date")}</label><input id="fu-date" className="field h-11 py-0 font-mono" type="date" value={f.date} max={pipeline.today} onChange={(e) => setF({ ...f, date: e.target.value })} required /></div>
          <div><label className="label" htmlFor="fu-ch">{tx("mail.log.channel")}</label><select id="fu-ch" className="field h-11 py-0" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as NonNullable<Touch["channel"]> })}>{CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
        </div>
        <div>
          <label className="label" htmlFor="fu-contact">{tx("mail.log.contact")}{" "}<span className="font-normal text-jh-mute">{tx("mail.log.optional")}</span></label>
          {entry.contacts.length > 0 ? (
            <select id="fu-contact" className="field h-11 py-0" value={f.contactId} onChange={(e) => setF({ ...f, contactId: e.target.value })}>
              {entry.contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.title ? ` — ${c.title}` : ""}</option>)}
              <option value="">{tx("mail.log.someone-else")}</option>
            </select>
          ) : null}
          {(entry.contacts.length === 0 || f.contactId === "") && <input id={entry.contacts.length ? "fu-contact-name" : "fu-contact"} className={`field h-11 py-0 ${entry.contacts.length ? "mt-2" : ""}`} value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} placeholder={tx("mail.log.who-you-reached-out-to")} />}
        </div>
        <div><label className="label" htmlFor="fu-notes">Notes <span className="font-normal text-jh-mute">{tx("mail.log.optional")}</span></label><textarea id="fu-notes" className="field" rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder={tx("mail.log.what-you-said-what-youre-waiting")} /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}

// career-ops' next-date-dialog: "- next #N date (set today)". Overrides the computed schedule until you log a
// follow-up, which resumes the normal cadence.
export function PinNextDateSheet({ entry, pipeline, onClose }: { entry: FollowupEntry; pipeline: Pipeline; onClose: () => void }) {
  const tx = useText(MAIL_TEXT);
  const app = entry.application;
  const [date, setDate] = useState(entry.nextOverride ?? entry.nextFollowupDate ?? addDays(pipeline.today, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(pin: { date: string; setDate: string } | null) {
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try { await patchDoc(paths.application(pipeline.uid, app.id), { followupPin: pin }); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update the pin."); setBusy(false); }
  }

  return (
    <Sheet title={tx("mail.log.pin-next-follow-up")} eyebrow={`${app.company} — ${app.role}`} onClose={onClose}
      footer={<SheetFooter primary={{ label: tx("mail.log.pin-date"), form: "pin-next", busy }} secondary={{ label: tx("mail.log.cancel"), onClick: onClose }} danger={entry.nextOverride ? { label: tx("mail.log.clear-pin"), onClick: () => save(null), disabled: busy } : undefined} />}>
      <form id="pin-next" onSubmit={(e) => { e.preventDefault(); void save({ date, setDate: pipeline.today }); }} className="space-y-4">
        <div><label className="label" htmlFor="pin-date">{tx("mail.log.next-follow-up-date")}</label><input id="pin-date" className="field h-11 py-0 font-mono" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></div>
        <div className="flex flex-wrap gap-2">
          {[3, 7, 14].map((n) => <button key={n} type="button" className="btn-secondary btn-sm" onClick={() => setDate(addDays(pipeline.today, n))}>{tx("mail.log.days", { n: String(n) })}</button>)}
        </div>
        {entry.nextOverride && <p className="text-sm text-jh-mute">{tx("mail.log.currently-pinned-to", { date: fmtDate(entry.nextOverride) })}</p>}
        <p className="text-xs text-jh-mute">{tx("mail.log.overrides-the-computed-schedule-until-you")}</p>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}

// career-ops' retire directive: "- cleared #N date — note". Takes ONE application out of the cadence — for a cold ATS
// submission with nobody to chase. The row keeps its status, replies are still caught, and logging a follow-up after
// today brings it back.
export function RetireFollowupSheet({ entry, pipeline, onClose }: { entry: FollowupEntry; pipeline: Pipeline; onClose: () => void }) {
  const tx = useText(MAIL_TEXT);
  const app = entry.application;
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pipeline.uid) return;
    setBusy(true); setError(null);
    try { await patchDoc(paths.application(pipeline.uid, app.id), { followupRetired: { setDate: pipeline.today, ...(note.trim() ? { note: note.trim() } : {}) } }); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not retire it."); setBusy(false); }
  }

  return (
    <Sheet title={tx("mail.log.stop-following-up")} eyebrow={`${app.company} — ${app.role}`} onClose={onClose} dirty={!!note}
      footer={<SheetFooter primary={{ label: tx("mail.log.retire"), form: "retire-fu", busy, busyLabel: tx("mail.log.retiring") }} secondary={{ label: tx("mail.log.cancel"), onClick: onClose }} />}>
      <form id="retire-fu" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-jh-body">{tx("mail.log.drops-this-application-out-of-the")}{" "}{app.state === "applied" ? "Applied" : tx("mail.log.where-it-is")}{" "}{tx("mail.log.on-the-pipeline-and-a-reply")}</p>
        <div><label className="label" htmlFor="ret-note">Why <span className="font-normal text-jh-mute">{tx("mail.log.optional")}</span></label><input id="ret-note" className="field h-11 py-0" value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx("mail.log.no-contact-on-file-no-warm")} /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
