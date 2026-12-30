"use client";

import { useMemo, useState } from "react";
import { paths, useLiveDoc } from "@/lib/firestore/db";
import type { Pipeline } from "@/lib/pipeline/usePipeline";
import type { Application, Workbook } from "@/lib/pipeline/types";
import { Mono } from "../shared";
import DraftSheet, { postingContext } from "./DraftSheet";
import { KitWord as Word } from "@/components/pipeline/Words";

// career-ops' salary-gap (desired · advertised · actual, with the floor as the walk-away line) computed here,
// then negotiation-roi: talking points anchored only in figures your CV carries.
const num = (s: string): number | null => { const m = s.replace(/[,\s]/g, "").match(/(\d+(?:\.\d+)?)\s*([kK])?/); if (!m) return null; const n = Number(m[1]) * (m[2] ? 1000 : 1); return Number.isFinite(n) ? n : null; };
const range = (s: string): [number, number] | null => { const ps = s.split(/\s*(?:–|-|to)\s*/).map(num).filter((n): n is number => n !== null); return ps.length >= 2 ? [Math.min(ps[0], ps[1]), Math.max(ps[0], ps[1])] : ps.length === 1 ? [ps[0], ps[0]] : null; };
const fmt = (n: number, cur: string) => `${cur ? `${cur} ` : ""}${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
const pct = (a: number, b: number) => (b ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)} %` : "—");

export default function SalaryGapSheet({ app, pipeline, onClose }: { app: Application; pipeline: Pipeline; onClose: () => void }) {
  const { data: workbook } = useLiveDoc<Workbook>(pipeline.uid ? paths.workbook(pipeline.uid) : null);
  const s = workbook?.salary ?? {};
  const [desired, setDesired] = useState(s.range ?? "");
  const [floor, setFloor] = useState(s.floor ?? "");
  const [advertised, setAdvertised] = useState("");
  const [actual, setActual] = useState("");
  const [competing, setCompeting] = useState("");
  const cur = (s.currency ?? "").trim();

  const g = useMemo(() => {
    const d = range(desired), f = num(floor), a = range(advertised), x = num(actual);
    const rows: { label: string; value: string; note: string }[] = [];
    if (x !== null && d) rows.push({ label: "Offer vs your target", value: `${fmt(x, cur)} vs ${fmt(d[0], cur)}–${fmt(d[1], cur)}`, note: x >= d[1] ? "at or above the top of your range" : x >= d[0] ? `inside your range · ${pct(x, d[1])} to the top` : `${pct(x, d[0])} below the bottom of your range` });
    if (x !== null && f !== null) rows.push({ label: "Offer vs your floor", value: `${fmt(x, cur)} vs ${fmt(f, cur)}`, note: x < f ? "UNDER YOUR WALK-AWAY FLOOR" : `${pct(x, f)} above the floor` });
    if (x !== null && a) rows.push({ label: "Offer vs what was advertised", value: `${fmt(x, cur)} vs ${fmt(a[0], cur)}–${fmt(a[1], cur)}`, note: x >= a[1] ? "at the top of the posted band or above" : x >= a[0] ? `inside the posted band · ${pct(x, a[1])} to its top` : `${pct(x, a[0])} under the posted band` });
    if (a && d && x === null) rows.push({ label: "Advertised vs your target", value: `${fmt(a[0], cur)}–${fmt(a[1], cur)} vs ${fmt(d[0], cur)}–${fmt(d[1], cur)}`, note: a[1] < d[0] ? "the whole band is under your range" : a[0] > d[1] ? "the whole band is above your range" : "the bands overlap" });
    return { rows, underFloor: x !== null && f !== null && x < f };
  }, [desired, floor, advertised, actual, cur]);

  const buildAsk = () => [
    `Negotiation talking points for the offer from ${app.company} for ${app.role}.`,
    `Currency: ${cur || "as in my profile"}. My desired range: ${desired || "not set"}. My floor: ${floor || "not set"}. Advertised: ${advertised || "not stated"}. Offered: ${actual || "not yet"}.`,
    competing.trim() ? `Competing offer: ${competing.trim()}.` : "No competing offer.",
    `Computed gaps: ${g.rows.map((r) => `${r.label}: ${r.value} (${r.note})`).join("; ") || "none yet"}.`,
    s.script ? `\nMy negotiation script (my words): ${s.script}` : "",
    postingContext(app),
  ].filter(Boolean).join("\n");

  return (
    <DraftSheet app={app} pipeline={pipeline} onClose={onClose} mode="negotiation" saveKey="salaryGap" fileStem="negotiation"
      title={<Word k="kit.salary.salary-gap" v={{ company: app.company }} />} eyebrow={`Tracker · ${app.role}`} runLabel={<Word k="kit.salary.draft-the-talking-points" />}
      description={<Word k="kit.salary.where-the-offer-sits-against-your" />}
      ready={!!actual.trim() || !!advertised.trim()} notReady="Enter the offer, or at least the advertised figure."
      prelude={g.rows.length > 0 ? (
        <section className="space-y-2" aria-label="Gaps">
          <ol className="rows">{g.rows.map((r) => <li key={r.label} className="row grid-cols-[minmax(0,1fr)_auto]"><span className="min-w-0"><span className="block font-display text-ui font-semibold text-jh-ink">{r.label}</span><span className={`block text-sm ${r.note.startsWith("UNDER") ? "text-jh-red font-semibold" : "text-jh-mute"}`}>{r.note}</span></span><Mono className="text-jh-ink">{r.value}</Mono></li>)}</ol>
          {g.underFloor && <p role="alert" className="text-sm text-jh-red"><Word k="kit.salary.under-your-floor-your-profile-calls" /></p>}
        </section>
      ) : undefined}
      inputs={<>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="sg-desired"><Word k="kit.salary.your-target-range" /></label><input id="sg-desired" className="field h-11 py-0 font-mono" value={desired} onChange={(e) => setDesired(e.target.value)} placeholder="180,000 – 220,000" /></div>
          <div><label className="label" htmlFor="sg-floor"><Word k="kit.salary.your-walk-away-floor" /></label><input id="sg-floor" className="field h-11 py-0 font-mono" value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="160,000" /></div>
          <div><label className="label" htmlFor="sg-adv"><Word k="kit.salary.advertised-in-the-posting" /></label><input id="sg-adv" className="field h-11 py-0 font-mono" value={advertised} onChange={(e) => setAdvertised(e.target.value)} placeholder="170k – 200k, or blank" /></div>
          <div><label className="label" htmlFor="sg-actual"><Word k="kit.salary.offered" /></label><input id="sg-actual" className="field h-11 py-0 font-mono" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="185,000" /></div>
        </div>
        <div><label className="label" htmlFor="sg-comp"><Word k="kit.salary.competing-offer-optional" /></label><input id="sg-comp" className="field h-11 py-0" value={competing} onChange={(e) => setCompeting(e.target.value)} placeholder="Only if real: company and number" /></div>
        <p className="text-xs text-jh-mute"><Word k="kit.salary.base-figures-same-currency" />{cur ? ` (${cur})` : ""}. Nothing here estimates a market rate — the comparison is to your own numbers and the posting&rsquo;s.</p>
      </>}
      buildAsk={buildAsk} />
  );
}
