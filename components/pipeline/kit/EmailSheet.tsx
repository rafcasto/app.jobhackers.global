"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, FileText, Link2, Paperclip, Plus, Send, X } from "lucide-react";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Contact } from "@/lib/pipeline/types";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import { onApplication } from "@/lib/pipeline/contacts";
import { CONTACT_TYPE_LABEL } from "@/lib/pipeline/stages";
import { PROVIDER_LABEL, sendingAccount, senderLabel, type MailboxSettings } from "@/lib/mail/types";
import { fileToBase64, sendMail } from "@/lib/mail/client";
import { parseEmailDraft } from "@/lib/mail/draft";
import { ATTACH_ACCEPT, ATTACH_MAX_BYTES, attachmentType, fileSize } from "@/lib/mail/attachments";
import { isEmail } from "@/lib/mail/mime";
import DraftSheet, { postingContext } from "./DraftSheet";
import ContactSheet from "../ContactSheet";
import { LinkContactSheet } from "../ApplicationPeople";

const VARIANTS = [
  { key: "hr_application", label: "Application to a recruiter", help: "Your CV attached, for a posted role. Formal, concise." },
  { key: "referral_request", label: "Referral request", help: "Asking a contact to refer you or point you to the right person. Warm, easy to forward." },
  { key: "cold_application", label: "Cold application", help: "No posted role. Value first, one specific ask." },
  { key: "process_stuck", label: "Something broke", help: "A form that won't submit, a dead link, a scheduling page that fails — one precise ask." },
  { key: "confirmed_time_noshow", label: "They didn't call", help: "A confirmed time came and went. Time-anchored, not apologetic." },
] as const;
type Variant = (typeof VARIANTS)[number]["key"];
/** The three ways to reach out, and the two for when a process breaks: shown apart, the second pair behind a link. */
const OUTREACH_KINDS = VARIANTS.slice(0, 3), TROUBLE_KINDS = VARIANTS.slice(3);
const isTrouble = (v: Variant) => TROUBLE_KINDS.some((x) => x.key === v);
/** The kind a contact's type suggests, until the member picks one: someone who knows you gets a referral request. */
export const variantFor = (type: Contact["type"] | undefined): Variant => (type === "internal-referral" || type === "peer" ? "referral_request" : "hr_application");

// career-ops' email mode: five variants, subject + body, the attachment checklist. The recipient is one of the
// application's contacts; once drafted, the member can edit it and send it from their linked Gmail with the CV, the
// cover letter and an assessment file — each optional, their pick. Nothing sends without the click.
// `findPeopleHref` (the kit page's Tailor outreach): where People research is, offered when there is no one to write to.
export default function EmailSheet({ app, pipeline, onClose, findPeopleHref }: { app: Application; pipeline: Pipeline; onClose: () => void; findPeopleHref?: string }) {
  const [pickedVariant, setPickedVariant] = useState<Variant | null>(null);
  const [moreKinds, setMoreKinds] = useState(false);
  const contacts = useMemo(() => pipeline.contacts.filter((c) => onApplication(c, app.id)).sort((a, b) => Number(!!b.email) - Number(!!a.email) || a.name.localeCompare(b.name)), [pipeline.contacts, app.id]);
  const [pickedId, setPickedId] = useState<string>("");
  const contact = contacts.find((c) => c.id === pickedId) ?? contacts[0] ?? null;
  const variant = pickedVariant ?? variantFor(contact?.type);
  const kinds = moreKinds || isTrouble(variant) ? VARIANTS : OUTREACH_KINDS;
  const [notes, setNotes] = useState("");
  const [linking, setLinking] = useState(false);
  const [adding, setAdding] = useState(false);
  const needsNotes = variant === "process_stuck" || variant === "confirmed_time_noshow";
  const ready = !needsNotes || notes.trim().length > 0;

  const buildAsk = () => [
    postingContext(app),
    `\nVariant: ${variant}.`,
    contact ? `Recipient: ${contact.name}${contact.title ? `, ${contact.title}` : ""} (${CONTACT_TYPE_LABEL[contact.type]}).` : "Recipient unknown — a neutral greeting.",
    `On this row: ${app.cvPayload || app.tailoredCv ? "a tailored CV exists" : "no tailored CV"}; ${app.coverLetter ? "a cover letter exists" : "no cover letter"}.`,
    notes.trim() ? `What the member says about the situation (their words, usable as given):\n${notes.trim()}` : "",
    `Today's date: ${pipeline.today}.`,
  ].filter(Boolean).join("\n");

  return (
    <>
      <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="email" saveKey="email" fileStem="email"
        title={`Email — ${app.company}`} eyebrow={`Tracker · ${app.role}`} runLabel="Draft the email"
        description="Draft it, edit it, then send it from your Gmail with the files you pick. Nothing sends until you press Send."
        ready={ready} notReady={variant === "process_stuck" ? "Say what broke: which step, what you saw, when (with timezone), what you already retried." : "Give the confirmed time and who confirmed it."}
        inputs={<>
          <fieldset>
            <legend className="label">To</legend>
            {contacts.length ? (
              <>
                <div className="space-y-2">
                  {contacts.map((c) => (
                    <Choice key={c.id} name="em-to" checked={c.id === contact?.id} onChange={() => setPickedId(c.id)}
                      title={c.name} tag={CONTACT_TYPE_LABEL[c.type]} detail={[c.title, c.email || "no email saved — add one to send from here"].filter(Boolean).join(" · ")} />
                  ))}
                </div>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <button type="button" className="quiet text-xs" onClick={() => setLinking(true)}>Link another contact</button>
                  {findPeopleHref && <Link href={findPeopleHref} className="quiet text-xs">Find someone else</Link>}
                </p>
              </>
            ) : (
              <div className="rounded-sm border border-dashed border-jh-line-2 p-4">
                <p className="font-display text-sm font-semibold text-jh-ink">No one to write to yet</p>
                <p className="mt-0.5 max-w-prose text-sm text-jh-mute">An email to a named person gets read. {findPeopleHref ? "Find the hiring manager or recruiter first, or add someone you already have." : "Link the person you’re writing to. Sending needs a contact on this role."}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {findPeopleHref && <Link href={findPeopleHref} className="btn-primary btn-sm">Find people</Link>}
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setLinking(true)}><Link2 className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Link contact</button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> New</button>
                </div>
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend className="label">What kind of email</legend>
            <div className="space-y-2">
              {kinds.map((x) => <Choice key={x.key} name="em-v" checked={x.key === variant} onChange={() => setPickedVariant(x.key)} title={x.label} detail={x.help} />)}
            </div>
            {kinds.length < VARIANTS.length && <button type="button" className="quiet mt-2 text-xs" onClick={() => setMoreKinds(true)}>Something went wrong with the process instead?</button>}
          </fieldset>
          <div>
            <label className="label" htmlFor="em-notes">{needsNotes ? "What happened" : "Anything the email should know (optional)"}</label>
            <textarea id="em-notes" className="field resize-none text-ui" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder={variant === "process_stuck" ? "The Workday form reloads on Submit with no error — tried Chrome and Safari, 3 Dec 21:10 and 21:40 NZDT. Assessment window closes Friday." : variant === "confirmed_time_noshow" ? "Sam confirmed Thursday 2pm NZDT by email on Monday; no call came." : variant === "referral_request" ? "Priya and I worked together at Xero in 2022." : "Application reference, who sent you the role, anything they said."} />
          </div>
        </>}
        buildAsk={buildAsk}
        after={(text) => <SendPanel key={`${text.length}:${contact?.id ?? ""}`} app={app} pipeline={pipeline} contact={contact} draft={text} onLink={() => setLinking(true)} />} />
      {linking && <LinkContactSheet app={app} pipeline={pipeline} onClose={() => setLinking(false)} onAddNew={() => { setLinking(false); setAdding(true); }} onLinked={setPickedId} />}
      {adding && <ContactSheet pipeline={pipeline} onClose={() => setAdding(false)} initial={{ applicationId: app.id, company: app.company, type: "recruiter" }} onSaved={(id) => setPickedId(id)} />}
    </>
  );
}

/** The draft as a message: edit subject and body, pick the files, send from the linked Gmail. */
function SendPanel({ app, pipeline, contact, draft, onLink }: { app: Application; pipeline: Pipeline; contact: Contact | null; draft: string; onLink: () => void }) {
  const parsed = useMemo(() => parseEmailDraft(draft), [draft]);
  const [subject, setSubject] = useState(parsed.subject);
  const [body, setBody] = useState(parsed.body);
  const { data: mailbox } = useLiveDoc<MailboxSettings>(pipeline.uid ? paths.mailbox(pipeline.uid) : null);
  const account = sendingAccount(mailbox);
  const canAttach = account?.provider === "gmail";
  const hasCv = !!app.cvPayload;
  const hasCover = !!app.coverLetter?.trim();
  const [cv, setCv] = useState(hasCv);
  const [cover, setCover] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  // The latest assessment with a link (a repo, a hosted take-home): one click puts it in the body.
  const assessmentLink = [...(app.assessments ?? [])].reverse().map((a) => a.proof || a.requirementsUrl || "").find((u) => /^https?:\/\//i.test(u)) ?? null;
  const to = contact?.email?.trim() ?? "";
  const kind = pipeline.touches.some((t) => t.contactId === contact?.id && t.applicationId === app.id && t.direction === "out") ? "followup" : "outreach";

  function pick(f: File | null) {
    setError(null);
    if (!f) return;
    if (!attachmentType(f.name)) { setError("That file type can't be attached. PDF, Word, text, images, spreadsheets, slides or a ZIP."); return; }
    if (f.size > ATTACH_MAX_BYTES) { setError(`That file is ${fileSize(f.size)} — the limit is ${fileSize(ATTACH_MAX_BYTES)}. Put a link to it in the email instead.`); return; }
    setFile(f);
  }

  function insertLink() {
    if (!assessmentLink || body.includes(assessmentLink)) return;
    // Above the sign-off: the last paragraph is the name and contact block.
    const parts = body.split(/\n{2,}/);
    const line = `My assessment: ${assessmentLink}`;
    setBody(parts.length > 1 ? [...parts.slice(0, -1), line, parts[parts.length - 1]].join("\n\n") : `${body}\n\n${line}`);
  }

  async function send() {
    if (!pipeline.user || !account || !contact || !isEmail(to)) return;
    setBusy(true); setError(null);
    try {
      const r = await sendMail(pipeline.user, {
        provider: account.provider, to, subject: subject.trim(), body: body.trim(), contactId: contact.id, applicationId: app.id, kind, at: pipeline.today,
        attach: canAttach ? { cv: cv && hasCv, coverLetter: cover && hasCover } : undefined,
        file: canAttach && file ? { name: file.name, data: await fileToBase64(file) } : null,
      });
      const n = r.attachments?.length ?? 0;
      setSent(`Sent to ${contact.name}${n ? ` with ${n} attachment${n === 1 ? "" : "s"}` : ""}. It's logged under Comms on this role.`);
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't send."); }
    finally { setBusy(false); }
  }

  const missing = !contact ? "Link a contact to send." : !isEmail(to) ? `${contact.name} has no email address saved.` : !subject.trim() ? "Add a subject." : !body.trim() ? "Write the message." : null;

  return (
    <section className="space-y-4 border-t border-jh-line pt-6" aria-label="Send">
      <h3 className="eyebrow">Send</h3>
      {parsed.preface && <p className="fact whitespace-pre-wrap text-xs">{parsed.preface}</p>}
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[5rem_minmax(0,1fr)] sm:items-center">
        <span className="label mb-0">To</span>
        <p className="text-ui text-jh-ink">{contact ? <>{contact.name} <span className="text-jh-mute">{to ? `<${to}>` : "· no email"}</span></> : <button type="button" className="link text-sm" onClick={onLink}>Link a contact</button>}</p>
        <span className="label mb-0">From</span>
        <p className="text-ui text-jh-ink">{account ? account.account.email : <Link href="/settings#s-mail" className="link text-sm">Connect Gmail in Settings › Email</Link>}</p>
      </div>
      <div><label className="label" htmlFor="em-subject">Subject</label><input id="em-subject" className="field h-11 py-0" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!!sent} /></div>
      <div>
        <label className="label" htmlFor="em-body">Message</label>
        <textarea id="em-body" className="field text-ui leading-relaxed" rows={12} value={body} onChange={(e) => setBody(e.target.value)} disabled={!!sent} />
        {assessmentLink && !body.includes(assessmentLink) && !sent && <button type="button" className="quiet mt-1 text-xs" onClick={insertLink}>Add the assessment link to the message</button>}
      </div>

      <fieldset className="space-y-2" disabled={!!sent || !canAttach}>
        <legend className="label">Attach</legend>
        <ul className="rows">
          <AttachRow checked={cv && hasCv} onChange={setCv} disabled={!hasCv} title="CV" detail={hasCv ? `PDF · ${app.cvPdfFormat === "letter" ? "Letter" : "A4"}` : "No CV PDF yet — make one in Kit › CV PDF"} />
          <AttachRow checked={cover && hasCover} onChange={setCover} disabled={!hasCover} title="Cover letter" detail={hasCover ? "PDF, from the saved letter" : "None saved — draft one in Kit › Cover letter"} />
          <li className="row grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center">
            <Paperclip className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
            <span className="min-w-0">
              <span className="block text-ui text-jh-ink">Assessment <span className="text-sm text-jh-mute">(optional)</span></span>
              <span className="block truncate text-sm text-jh-mute">{file ? `${file.name} · ${fileSize(file.size)}` : `Any file up to ${fileSize(ATTACH_MAX_BYTES)} — sent, not stored`}</span>
            </span>
            {file
              ? <button type="button" className="icon-btn" onClick={() => { setFile(null); if (picker.current) picker.current.value = ""; }} aria-label="Remove the file"><X className="h-4 w-4" strokeWidth={1.5} aria-hidden /></button>
              : <button type="button" className="btn-secondary btn-sm" onClick={() => picker.current?.click()}>Choose file</button>}
            <input ref={picker} type="file" className="sr-only" accept={ATTACH_ACCEPT} onChange={(e) => pick(e.target.files?.[0] ?? null)} tabIndex={-1} aria-hidden />
          </li>
        </ul>
        {account && !canAttach && <p className="text-xs text-jh-mute">Attachments send from Gmail for now — {PROVIDER_LABEL[account.provider]} sends the text only.</p>}
      </fieldset>

      {sent ? (
        <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> {sent}</p>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {missing && <p className="mr-auto text-sm text-jh-mute">{missing}</p>}
          <button type="button" className="btn-primary" onClick={send} disabled={busy || !!missing || !account}>
            <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? (cv || cover ? "Preparing files and sending…" : "Sending…") : account ? `Send from ${senderLabel(account.provider, account.account.email)}` : "Send"}
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
    </section>
  );
}

/** One option in a short list: the whole row is the target, the picked one carries the ink border. Options stay
 *  visible with their one-line help, so nothing has to be opened to compare them. */
function Choice({ name, checked, onChange, title, detail, tag }: { name: string; checked: boolean; onChange: () => void; title: string; detail?: string; tag?: string }) {
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-sm border px-3 py-2 transition-colors duration-200 ease-out focus-within:ring-2 focus-within:ring-jh-red/15 ${checked ? "border-jh-ink bg-jh-mist/40" : "border-jh-line hover:border-jh-line-2"}`}>
      <input type="radio" name={name} className="mt-1 h-4 w-4 shrink-0 accent-jh-red" checked={checked} onChange={onChange} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`font-display text-sm text-jh-ink ${checked ? "font-semibold" : "font-medium"}`}>{title}</span>
          {tag && <span className="pill-neutral">{tag}</span>}
        </span>
        {detail && <span className="mt-0.5 block text-xs text-jh-mute">{detail}</span>}
      </span>
    </label>
  );
}

function AttachRow({ checked, onChange, disabled, title, detail }: { checked: boolean; onChange: (v: boolean) => void; disabled: boolean; title: string; detail: string }) {
  return (
    <li className="row items-center">
      <label className={`grid grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
        <input type="checkbox" className="h-4 w-4 accent-jh-red" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-ui text-jh-ink"><FileText className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden /> {title}</span>
          <span className="block truncate text-sm text-jh-mute">{detail}</span>
        </span>
      </label>
    </li>
  );
}
