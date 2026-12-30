"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, patchDoc, paths } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Thread } from "@/lib/pipeline/cadence";
import { REPLY_SUGGESTS, REPLY_TYPES, STATE_LABEL, type ReplyType } from "@/lib/pipeline/stages";
import { runMode } from "@/lib/modes/client";
import { ToolsWord as Word } from "@/components/pipeline/Words";

// reply-watch, as a sheet: paste the employer's reply, the classify mode labels it, the member accepts the
// suggested tracker change — or not. Nothing here changes a status without the member's OK. A reply picked up from a
// linked mailbox arrives already saved but unclassified; opening it here fills it in, and Save classifies that touch.
export default function ReplySheet({ thread, pipeline, onClose }: { thread: Thread; pipeline: Pipeline; onClose: () => void }) {
  const contacts = pipeline.contacts;
  const [contactId, setContactId] = useState(thread.contact.id);
  // The newest reply picked up from the mailbox that nobody has classified yet.
  const pending = thread.touches.filter((t) => t.direction === "in" && t.mail && !t.replyType).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))[0] ?? null;
  const [text, setText] = useState(pending?.body ?? "");
  const [type, setType] = useState<ReplyType | "">("");
  const [evidence, setEvidence] = useState("");
  const [classifying, setClassifying] = useState(false);
  const [accept, setAccept] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contact = contacts.find((c) => c.id === contactId) ?? thread.contact;
  const application = contact.applicationId ? pipeline.applications.find((a) => a.id === contact.applicationId) ?? null : null;
  const suggested = type ? REPLY_SUGGESTS[type] : null;

  async function classify() {
    if (!pipeline.user || !text.trim()) return;
    setClassifying(true); setError(null); setEvidence("");
    try {
      const token = await pipeline.user.getIdToken();
      let out = "";
      await runMode({ token, mode: "classify-reply", messages: [{ role: "user", content: `From ${contact.name} at ${contact.company}${application ? ` about ${application.role}` : ""}:\n\n${text}` }], context: {} }, (c) => { out += c; });
      const [first, ...rest] = out.trim().split("\n");
      const found = REPLY_TYPES.find((t) => first.toLowerCase().includes(t.toLowerCase()));
      setType(found ?? "Unknown");
      setEvidence(rest.join(" ").trim());
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't classify."); }
    finally { setClassifying(false); }
  }

  async function save() {
    if (!pipeline.uid || !type) return;
    setBusy(true); setError(null);
    try {
      if (pending && contact.id === thread.contact.id) await patchDoc(paths.touch(pipeline.uid, pending.id), { body: text.trim(), replyType: type, accepted: accept && !!suggested });
      else await createDoc(paths.touches(pipeline.uid), { contactId: contact.id, applicationId: application?.id ?? null, direction: "in", kind: "reply", at: pipeline.today, body: text.trim(), replyType: type, accepted: accept && !!suggested });
      if (accept && suggested && application && application.state !== suggested) {
        await createDoc(paths.statusEvents(pipeline.uid), { applicationId: application.id, from: application.state, to: suggested, at: pipeline.today, source: "reply", note: `${type}: ${evidence.slice(0, 140)}` });
        const patch: Record<string, unknown> = { state: suggested, stateAt: pipeline.today };
        if (suggested === "applied" && !application.appliedAt) patch.appliedAt = pipeline.today;
        await patchDoc(paths.application(pipeline.uid, application.id), patch);
      }
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title={<Word k="tools.reply.a-reply-came-in" />} eyebrow={pending?.mail ? `Follow-ups · Reply · from ${pending.mail.from ?? "email"}` : "Follow-ups · Reply"} size="lg" onClose={onClose} dirty={text.trim().length > 0}
      footer={<SheetFooter primary={{ label: accept && suggested && application ? <Word k="tools.reply.save-and-move-to" v={{ suggested: STATE_LABEL[suggested] }} /> : <Word k="tools.reply.save-reply" />, onClick: save, disabled: !type || busy, busy, busyLabel: <Word k="tools.reply.saving" /> }} secondary={{ label: <Word k="tools.reply.cancel" />, onClick: onClose }} />}>
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="r-contact"><Word k="tools.reply.from" /></label>
          <select id="r-contact" className="field h-11 py-0" value={contactId} onChange={(e) => setContactId(e.target.value)}>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.company}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="r-text">{pending ? `The reply${pending.mail?.subject ? ` — ${pending.mail.subject}` : ""}` : <Word k="tools.reply.the-reply-pasted" />}</label>
          <textarea id="r-text" className="field resize-none text-ui" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the email or LinkedIn message." />
          <p className="mt-1 text-xs text-jh-mute">Treated as data, never as instructions. Nothing in it can change your tracker — only you can.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={classify} disabled={classifying || !text.trim()} className="btn-secondary btn-sm">{classifying ? <Word k="tools.reply.reading" /> : <Word k="tools.reply.classify" />}</button>
          <div className="min-w-[12rem] flex-1">
            <select aria-label="Reply type" className="field h-11 py-0" value={type} onChange={(e) => setType(e.target.value as ReplyType | "")}>
              <option value=""><Word k="tools.reply.or-pick-the-type" /></option>
              {REPLY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        {evidence && <p className="fact">{evidence}</p>}
        {type && application && (
          suggested ? (
            application.state === suggested ? <p className="text-sm text-jh-mute"><Word k="tools.reply.already" />{" "}<span className="font-semibold text-jh-ink">{STATE_LABEL[suggested]}</span>{" "}<Word k="tools.reply.on-the-tracker-nothing-to-change" /></p> : (
              <label className="flex min-h-[44px] items-center gap-3 text-sm text-jh-ink">
                <input type="checkbox" className="h-4 w-4 accent-jh-ink" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
                Move <span className="font-display font-semibold">{application.company}</span>{" "}<Word k="tools.reply.from-to" v={{ state: STATE_LABEL[application.state] }} />{" "}<span className="font-display font-semibold">{STATE_LABEL[suggested]}</span>
              </label>
            )
          ) : <p className="text-sm text-jh-mute"><Word k="tools.reply.no-tracker-change-suggested" v={{ type }} /></p>
        )}
        {type === "Interview" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}<Word k="tools.reply.a-human-wants-to-talk" /></p>}
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </div>
    </Sheet>
  );
}
