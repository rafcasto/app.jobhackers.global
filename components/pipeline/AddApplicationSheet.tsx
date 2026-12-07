"use client";

import { useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, paths } from "@/lib/firestore/db";
import { STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";

const START_STATES: ApplicationState[] = ["discovered", "evaluated", "applied"];

export default function AddApplicationSheet({ uid, today, onClose }: { uid: string; today: string; onClose: () => void }) {
  const [f, setF] = useState({ company: "", role: "", url: "", industry: "", source: "", score: "", state: "evaluated" as ApplicationState, at: today });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = Object.values(f).some((v, i) => i < 6 && v.trim() !== "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const score = f.score.trim() === "" ? null : Number(f.score);
      const ref = await createDoc(paths.applications(uid), {
        company: f.company.trim(), role: f.role.trim(), url: f.url.trim(), industry: f.industry.trim(), source: f.source.trim(),
        score: Number.isFinite(score as number) ? score : null, state: f.state, stateAt: f.at, discoveredAt: f.at, appliedAt: f.state === "applied" ? f.at : null, discardReason: null, notes: "", updatedAt: Date.now(),
      });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: f.state, at: f.at, source: "web", note: "" });
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title="Add application" eyebrow="Pipeline" onClose={onClose} dirty={dirty} footer={<SheetFooter primary={{ label: "Add", form: "add-app", busy, busyLabel: "Adding…" }} secondary={{ label: "Cancel", onClick: onClose }} />}>
      <form id="add-app" onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="a-company">Company</label><input id="a-company" className="field h-11 py-0" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} required autoFocus /></div>
        <div><label className="label" htmlFor="a-role">Role</label><input id="a-role" className="field h-11 py-0" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} required /></div>
        <div><label className="label" htmlFor="a-url">Posting URL</label><input id="a-url" className="field h-11 py-0" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="a-industry">Industry</label><input id="a-industry" className="field h-11 py-0" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} /></div>
          <div><label className="label" htmlFor="a-source">Source</label><input id="a-source" className="field h-11 py-0" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Seek · LinkedIn · referral" /></div>
          <div><label className="label" htmlFor="a-score">Score (1–5)</label><input id="a-score" className="field h-11 py-0 font-mono" inputMode="decimal" value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} placeholder="4.2" /><p className="mt-1 text-xs text-jh-mute">4.0 is the apply line.</p></div>
          <div><label className="label" htmlFor="a-state">Starts as</label><select id="a-state" className="field h-11 py-0" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value as ApplicationState })}>{START_STATES.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</select></div>
        </div>
        <div><label className="label" htmlFor="a-at">On</label><input id="a-at" type="date" className="field h-11 py-0" value={f.at} max={today} onChange={(e) => setF({ ...f, at: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
