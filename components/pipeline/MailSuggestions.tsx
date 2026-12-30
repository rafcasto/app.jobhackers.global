"use client";

import { useState } from "react";
import CompanyLogo from "@/components/shell/CompanyLogo";
import { createDoc, patchDoc, paths, useLiveCollection } from "@/lib/firestore/db";
import type { MailSuggestion } from "@/lib/mail/types";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import ContactSheet from "./ContactSheet";
import { Mono, SectionHeading, fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { MAIL_TEXT } from "@/lib/text/mail";

// People at companies on the pipeline who emailed the member and aren't contacts yet (the mail sync finds them by the
// company's email domain). Add one and their message lands on the new contact's thread as a reply to classify, and
// their mail is tracked from then on. Not a contact → dismissed for good.
export default function MailSuggestions({ pipeline }: { pipeline: Pipeline }) {
  const tx = useText(MAIL_TEXT);
  const all = useLiveCollection<MailSuggestion>(pipeline.uid, paths.mailSuggestions, "lastSeenAt");
  // Hidden-market leads live under Follow-ups › Mail; this is people at companies already on the pipeline.
  const pending = all.data.filter((s) => s.status === "pending" && s.kind !== "lead");
  const [adding, setAdding] = useState<MailSuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!pending.length) return null;

  const dismiss = (s: MailSuggestion) => { if (pipeline.uid) void patchDoc(paths.mailSuggestion(pipeline.uid, s.id), { status: "dismissed" }); };

  async function saved(s: MailSuggestion, contactId: string, applicationId: string | null) {
    if (!pipeline.uid) return;
    setError(null);
    try {
      const l = s.last;
      await createDoc(paths.touches(pipeline.uid), {
        contactId, applicationId, direction: "in", kind: "reply", at: l.at, body: l.body, replyType: null, channel: "Email",
        mail: { provider: l.provider, messageId: l.messageId, threadId: l.threadId, rfcId: l.rfcId, subject: l.subject, from: s.name ? `${s.name} <${s.email}>` : s.email, to: null },
        domain: s.domain || null, matchReason: "manual", needsApplication: false,
      });
      await patchDoc(paths.mailSuggestion(pipeline.uid, s.id), { status: "saved", contactId });
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't record their message."); }
  }

  return (
    <section className="space-y-2" aria-label="New people writing to you">
      <SectionHeading count={pending.length}>{tx("mail.people.new-people-writing-to-you")}</SectionHeading>
      <ol className="fl-tools">
        {pending.map((s) => (
          <li key={s.id} className="fl-tool flex-wrap sm:flex-nowrap">
            <CompanyLogo name={s.company} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-medium leading-tight text-jh-ink">{s.name} <span className="font-body text-xs font-normal text-jh-mute">· {s.email}</span></p>
              <p className="mt-0.5 truncate text-xs text-jh-mute">{s.company}{s.last.subject ? <> · &ldquo;{s.last.subject}&rdquo;</> : null} · <Mono>{fmtDate(s.last.at)}</Mono>{s.count > 1 ? <> · <Mono>{s.count}</Mono> emails</> : null}</p>
              {s.last.body && <p className="mt-0.5 truncate text-xs text-jh-body">{s.last.body}</p>}
            </div>
            <button type="button" className="fl-link" onClick={() => dismiss(s)} aria-label={`Not a contact: ${s.email}`}>{tx("mail.people.not-a-contact")}</button>
            <button type="button" className="fl-btn" onClick={() => setAdding(s)}>{tx("mail.people.add-contact")}</button>
          </li>
        ))}
      </ol>
      <p className="fl-foot">{tx("mail.people.found-by-the-companys-email-domain")}</p>
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      {adding && (
        <ContactSheet pipeline={pipeline} onClose={() => setAdding(null)}
          initial={{ name: adding.name, email: adding.email, company: adding.company, applicationId: adding.applicationId ?? "", type: "recruiter" }}
          onSaved={(contactId, applicationId) => saved(adding, contactId, applicationId)} />
      )}
    </section>
  );
}
