"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Pencil, Trash2 } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { ConfirmBand } from "@/components/tracker/Sheet";
import { paths, patchDoc, removeDoc, useLiveCollection } from "@/lib/firestore/db";
import { LIBRARY_MAX_VALUE, type LibraryEntry, type LibraryKind } from "@/lib/apply/library";
import { flowCrumb } from "@/lib/flow/steps";
import { APPLY_HREF } from "@/lib/nav";
import { EmptyState, fmtDate } from "./shared";
import { useText } from "@/components/text/TextProvider";
import { RECORDS_TEXT } from "@/lib/text/records";

type Row = LibraryEntry & { id: string };

const KINDS: { key: LibraryKind; title: string; help: string }[] = [
  { key: "reusable", title: "Reused on every form", help: "Facts about you. When a form asks the same question, this answer is filled in." },
  { key: "sensitive", title: "Reused, and flagged for a look", help: "Visa, salary, legal and demographic answers you typed yourself. Filled in, and marked for you to check against the role." },
  { key: "essay", title: "Kept as reference", help: "Written for one company. Never typed into another company's form; the ones you wrote yourself guide the next draft's facts and voice." },
];

// Find & Apply › Apply › Answer library: every answer a form was filled with, by question. The server writes it at
// each fill (lib/server/answerLibrary.ts); here the member reads it, corrects an answer (their word from then on) or
// removes one.
export default function AnswerLibraryView() {
  const tx = useText(RECORDS_TEXT);
  const { user } = useAuth();
  const { data, loading } = useLiveCollection<Row>(user?.uid, paths.answerLibrary, "updatedAt");
  return (
    <div className="max-w-[960px]">
      <PageHeader eyebrow={flowCrumb("apply", "Answer library")} title={tx("records.answers.answer-library")}
        intro={tx("records.answers.every-answer-you-put-on-an")}
        actions={<Link href={`${APPLY_HREF}?step=submit`} className="fl-btn">{tx("records.answers.back-to-fill-submit")}</Link>} />
      {loading ? <p className="mt-6 animate-pulse text-sm text-jh-mute">{tx("records.answers.loading")}</p> : !data.length ? (
        <div className="card mt-6 p-6"><EmptyState title={tx("records.answers.nothing-saved-yet")} body={tx("records.answers.fill-a-form-with-the-browser")} action={<Link href={`${APPLY_HREF}?step=submit`} className="btn-secondary btn-sm">{tx("records.answers.open-fill-submit")}</Link>} /></div>
      ) : (
        <div className="mt-6 space-y-8">
          {KINDS.map((k) => {
            const rows = data.filter((r) => r.kind === k.key);
            if (!rows.length) return null;
            return (
              <section key={k.key} aria-label={k.title}>
                <div className="mb-1 flex items-baseline gap-2"><h2 className="text-base font-semibold leading-tight md:text-base">{k.title}</h2><span className="fl-num">{rows.length}</span></div>
                <p className="mb-3 max-w-prose text-sm text-jh-mute">{k.help}</p>
                <ol className="card divide-y divide-jh-line">{rows.map((r) => <EntryRow key={r.id} row={r} uid={user?.uid} />)}</ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function EntryRow({ row, uid }: { row: Row; uid?: string }) {
  const tx = useText(RECORDS_TEXT);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [text, setText] = useState(row.value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!uid || !text.trim()) return;
    setBusy(true); setError(null);
    // An answer corrected here is the member's own word from then on.
    try { await patchDoc(paths.answerLibraryEntry(uid, row.id), { value: text.trim().slice(0, LIBRARY_MAX_VALUE), edited: true }); setEditing(false); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!uid) return;
    setBusy(true); setError(null);
    try { await removeDoc(paths.answerLibraryEntry(uid, row.id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't delete."); setBusy(false); setRemoving(false); }
  }

  const from = [row.company, row.updatedAt ? fmtDate(new Date(row.updatedAt).toISOString().slice(0, 10)) : "", row.uses > 1 ? `${row.uses} forms` : ""].filter(Boolean).join(" · ");
  return (
    <li className="space-y-2 p-4">
      <p className="font-display text-sm font-medium leading-tight text-jh-ink">{row.question}</p>
      {editing ? (
        <div className="space-y-2">
          <textarea className="field text-ui" rows={Math.min(10, Math.max(2, Math.ceil(text.length / 90)))} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Answer to: ${row.question}`} />
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={busy || !text.trim()} className="fl-btn-primary">{busy ? tx("records.answers.saving") : tx("records.answers.save")}</button>
            <button type="button" onClick={() => { setEditing(false); setText(row.value); }} className="fl-link">{tx("records.answers.cancel")}</button>
          </div>
        </div>
      ) : <p className="whitespace-pre-wrap text-sm text-jh-body">{row.value}</p>}
      {removing ? <ConfirmBand text={tx("records.answers.delete-this-answer-the-next-form")} confirmLabel={tx("records.answers.delete")} cancelLabel={tx("records.answers.keep-it")} onConfirm={() => void remove()} onCancel={() => setRemoving(false)} busy={busy} /> : !editing && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-jh-mute">
          <span className={`flex items-center gap-1 ${row.edited ? "text-rb-green-dark" : ""}`}>{row.edited && <Check className="h-3 w-3" strokeWidth={2} aria-hidden />}{row.edited ? tx("records.answers.your-wording") : tx("records.answers.drafted-you-approved-it")}</span>
          {from && <span>{from}</span>}
          <span className="flex-1" />
          <button type="button" onClick={() => setEditing(true)} className="fl-link"><Pencil className="h-3 w-3" aria-hidden />{" "}{tx("records.answers.edit")}</button>
          <button type="button" onClick={() => setRemoving(true)} className="fl-link"><Trash2 className="h-3 w-3" aria-hidden />{" "}{tx("records.answers.delete")}</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
    </li>
  );
}
