"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { AddingWord as Word } from "@/components/pipeline/Words";

// A job description from a file — for a lead with no posting URL (a referral, a recruiter's email attachment, a PDF
// someone handed over). The file goes to /api/intake/extract (career-ops' intake.mjs: PDF text layer, .docx paragraphs,
// .md / .txt as is); its text comes back and fills the posting field. Nothing is stored by the upload itself.

const ACCEPT = ".pdf,.md,.markdown,.txt,.docx,application/pdf,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export default function JdUpload({ user, onText, disabled }: { user: { getIdToken: () => Promise<string> } | null | undefined; onText: (text: string, name: string) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function read(file: File) {
    if (!user) return;
    setBusy(true); setNote(null);
    try {
      const token = await user.getIdToken();
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/intake/extract", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: fd });
      if (!res.ok) throw new Error((await res.text()) || `The upload answered ${res.status}.`);
      const out = (await res.json()) as { name: string; chars: number; text: string };
      if (!out.text.trim()) throw new Error(`${out.name} had no text to read.`);
      onText(out.text, out.name);
      setNote({ ok: true, text: `Read ${out.name} — ${out.chars.toLocaleString()} characters.` });
    } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : "Couldn't read the file." }); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); }} />
      <button type="button" className="btn-secondary btn-sm" onClick={() => input.current?.click()} disabled={disabled || busy || !user}>
        <Upload className="h-4 w-4" strokeWidth={1.5} aria-hidden /> {busy ? <Word k="adding.upload.reading" /> : <Word k="adding.upload.upload-the-jd-pdf-md-txt" />}
      </button>
      {note && <span role={note.ok ? "status" : "alert"} className={`text-xs ${note.ok ? "text-jh-mute" : "text-jh-red"}`}>{note.text}</span>}
    </div>
  );
}
