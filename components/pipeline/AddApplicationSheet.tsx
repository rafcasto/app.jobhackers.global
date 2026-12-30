"use client";

import { useState } from "react";
import { Sheet, SheetFooter } from "@/components/tracker/Sheet";
import { createDoc, paths } from "@/lib/firestore/db";
import { STATE_LABEL, type ApplicationState } from "@/lib/pipeline/stages";
import JdUpload from "./JdUpload";
import MarketSwitch from "./MarketSwitch";
import { defaultMarket, type Market } from "@/lib/pipeline/market";
import { AddingWord as Word } from "@/components/pipeline/Words";

const START_STATES: ApplicationState[] = ["discovered", "evaluated", "applied"];
/** Triage reads at least this much posting text (lib/server/triage.ts' MIN_JD_CHARS). */
const MIN_JD_CHARS = 200;

// A row added by hand — a lead from an offline source (a referral, a recruiter's email, a PDF someone sent) often has no
// URL. The posting can be pasted or uploaded instead; with it on the row, triage (the first pass) starts straight away,
// and the row's Evaluate runs the full evaluation on the same text.
export default function AddApplicationSheet({ uid, user, today, onClose, onAdded }: { uid: string; user?: { getIdToken: () => Promise<string> } | null; today: string; onClose: () => void; onAdded?: (id: string) => void }) {
  const [f, setF] = useState({ company: "", role: "", url: "", industry: "", source: "", score: "", state: "evaluated" as ApplicationState, at: today, jd: "" });
  // Entered by hand: the hidden market by default, even with a posting link — the member flips it when it isn't.
  const [market, setMarket] = useState<Market>(defaultMarket(false));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = [f.company, f.role, f.url, f.industry, f.source, f.score, f.jd].some((v) => v.trim() !== "");
  const jd = f.jd.trim();
  const willTriage = jd.length >= MIN_JD_CHARS || (!!f.url.trim() && f.state === "discovered");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const score = f.score.trim() === "" ? null : Number(f.score);
      const ref = await createDoc(paths.applications(uid), {
        company: f.company.trim(), role: f.role.trim(), url: f.url.trim(), industry: f.industry.trim(), source: f.source.trim(), market,
        score: Number.isFinite(score as number) ? score : null, state: f.state, stateAt: f.at, discoveredAt: f.at, appliedAt: f.state === "applied" ? f.at : null, discardReason: null, notes: "",
        ...(jd ? { jd } : {}), ...(willTriage ? { triage: null, triageStatus: "pending" } : {}), updatedAt: Date.now(),
      });
      await createDoc(paths.statusEvents(uid), { applicationId: ref.id, from: null, to: f.state, at: f.at, source: "web", note: "" });
      // Triage runs on the server and writes its line on the row; the row shows it as running until then.
      if (willTriage && user) void user.getIdToken().then((token) => fetch("/api/triage", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ ids: [ref.id] }) })).catch(() => { /* shown on the row */ });
      onAdded?.(ref.id);
      onClose();
    } catch (err) { setError(err instanceof Error ? err.message : "Couldn't save."); setBusy(false); }
  }

  return (
    <Sheet title={<Word k="adding.manual.add-application" />} eyebrow="Pipeline" onClose={onClose} dirty={dirty} footer={<SheetFooter primary={{ label: <Word k="adding.manual.add" />, form: "add-app", busy, busyLabel: <Word k="adding.manual.adding" /> }} secondary={{ label: <Word k="adding.manual.cancel" />, onClick: onClose }} />}>
      <form id="add-app" onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="a-company"><Word k="adding.manual.company" /></label><input id="a-company" className="field h-11 py-0" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} required autoFocus /></div>
        <div><label className="label" htmlFor="a-role"><Word k="adding.manual.role" /></label><input id="a-role" className="field h-11 py-0" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} required /></div>
        <div><label className="label" htmlFor="a-url"><Word k="adding.manual.posting-url" /></label><input id="a-url" className="field h-11 py-0" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https:// — leave blank for an offline lead" /></div>
        <div>
          <label className="label" htmlFor="a-jd"><Word k="adding.manual.the-posting" /></label>
          <div className="mb-2"><JdUpload user={user} onText={(text) => setF((cur) => ({ ...cur, jd: text }))} disabled={busy} /></div>
          <textarea id="a-jd" className="field resize-none text-ui" rows={8} value={f.jd} onChange={(e) => setF({ ...f, jd: e.target.value })} placeholder="No URL? Upload the job description, or paste it here — title, company, the full description." />
          <p className="mt-1 text-xs text-jh-mute">
            {jd && jd.length < MIN_JD_CHARS ? <Word k="adding.manual.the-quick-score-needs-at-least" v={{ minimum: String(MIN_JD_CHARS), count: String(jd.length) }} /> : willTriage ? <Word k="adding.manual.a-quick-score-runs-against-your" /> : <Word k="adding.manual.optional-with-the-posting-here-a" />}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="a-industry"><Word k="adding.manual.industry" /></label><input id="a-industry" className="field h-11 py-0" value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} /></div>
          <div><label className="label" htmlFor="a-source"><Word k="adding.manual.source" /></label><input id="a-source" className="field h-11 py-0" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Seek · LinkedIn · referral" /></div>
          <div><label className="label" htmlFor="a-score"><Word k="adding.manual.score-1-5" /></label><input id="a-score" className="field h-11 py-0 font-mono" inputMode="decimal" value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} placeholder="4.2" /><p className="mt-1 text-xs text-jh-mute"><Word k="adding.manual.4-0-is-the-apply-line" /></p></div>
          <div><label className="label" htmlFor="a-state"><Word k="adding.manual.starts-as" /></label><select id="a-state" className="field h-11 py-0" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value as ApplicationState })}>{START_STATES.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</select></div>
        </div>
        <div role="group" aria-labelledby="a-market"><p id="a-market" className="label"><Word k="adding.manual.market" /></p><MarketSwitch value={market} onChange={setMarket} hint /></div>
        <div><label className="label" htmlFor="a-at"><Word k="adding.manual.on" /></label><input id="a-at" type="date" className="field h-11 py-0" value={f.at} max={today} onChange={(e) => setF({ ...f, at: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-jh-red">{error}</p>}
      </form>
    </Sheet>
  );
}
