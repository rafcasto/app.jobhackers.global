"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { db } from "@/lib/firebase/client";
import { DEFAULT_CADENCE } from "@/lib/pipeline/cadence";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { deleteSampleData } from "@/lib/pipeline/sample";
import type { CadenceSettings, Profile } from "@/lib/pipeline/types";
import { ConfirmBand } from "@/components/tracker/Sheet";
import Link from "next/link";
import { Shield } from "lucide-react";
import { ADMIN_HREF } from "@/lib/nav";

const CADENCE_FIELDS: { key: keyof CadenceSettings; label: string; help: string }[] = [
  { key: "applied_first", label: "After applying — first follow-up", help: "Days of silence before the first nudge." },
  { key: "applied_subsequent", label: "After applying — next follow-ups", help: "Days between later nudges." },
  { key: "applied_max_followups", label: "After applying — how many at most", help: "Then the thread goes quiet. Two is the default." },
  { key: "responded_initial", label: "After a reply — answer within", help: "Days." },
  { key: "responded_subsequent", label: "After a reply — then every", help: "Days, while they're engaged." },
  { key: "interview_thankyou", label: "After an interview — thank-you within", help: "Days. One." },
];

export default function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const uid = user?.uid;
  const { data: profile } = useLiveDoc<Profile>(uid ? paths.profile(uid) : null);
  const p = usePipeline();
  const [name, setName] = useState({ firstName: "", lastName: "", country: "" });
  const [cad, setCad] = useState<CadenceSettings>(DEFAULT_CADENCE);
  const [saved, setSaved] = useState<"profile" | "cadence" | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setName({ firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "", country: profile?.country ?? "" }); }, [profile]);
  useEffect(() => { setCad(p.cadence); }, [p.cadence]);

  const sample = {
    applications: p.applications.filter((a) => (a as { sample?: boolean }).sample).map((a) => a.id),
    statusEvents: p.events.filter((e) => (e as { sample?: boolean }).sample).map((e) => e.id),
    contacts: p.contacts.filter((c) => (c as { sample?: boolean }).sample).map((c) => c.id),
    touches: p.touches.filter((t) => (t as { sample?: boolean }).sample).map((t) => t.id),
  };
  const hasSample = sample.applications.length > 0;

  async function saveProfile(e: React.FormEvent) { e.preventDefault(); if (!uid) return; await mergeDoc(paths.profile(uid), name); flash("profile"); }
  async function saveCadence(e: React.FormEvent) { e.preventDefault(); if (!uid) return; await mergeDoc(paths.cadence(uid), { ...cad }); flash("cadence"); }
  function flash(k: "profile" | "cadence") { setSaved(k); setTimeout(() => setSaved(null), 2500); }
  async function removeSample() { if (!uid) return; setBusy(true); try { await deleteSampleData(db, uid, sample); setConfirm(false); } finally { setBusy(false); } }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title="Settings" intro="Who you are, and how the follow-up alarms are timed." />

      {isAdmin && (
        <Link href={ADMIN_HREF} className="card flex min-h-[44px] items-center gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist md:hidden">
          <Shield className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span className="font-display text-[15px] font-semibold text-jh-ink">Members</span>
          <span className="text-sm text-jh-mute">· admin</span>
        </Link>
      )}

      <section className="space-y-3" aria-labelledby="s-you">
        <h2 id="s-you" className="text-lg">You</h2>
        <form onSubmit={saveProfile} className="card space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="fn">First name</label><input id="fn" className="field h-11 py-0" value={name.firstName} onChange={(e) => setName({ ...name, firstName: e.target.value })} /></div>
            <div><label className="label" htmlFor="ln">Last name</label><input id="ln" className="field h-11 py-0" value={name.lastName} onChange={(e) => setName({ ...name, lastName: e.target.value })} /></div>
            <div><label className="label" htmlFor="co">Country</label><input id="co" className="field h-11 py-0" value={name.country} onChange={(e) => setName({ ...name, country: e.target.value })} /></div>
            <div><span className="label">Email</span><p className="fact truncate">{user?.email}</p></div>
          </div>
          <div className="flex items-center gap-3"><button type="submit" className="btn-primary">Save</button>{saved === "profile" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Saved</p>}</div>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby="s-cad">
        <h2 id="s-cad" className="text-lg">Follow-up cadence</h2>
        <p className="max-w-prose text-sm text-jh-mute">Every alarm on Messaging and Today is derived from these. Change a number and every due date recomputes.</p>
        <form onSubmit={saveCadence} className="card space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {CADENCE_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`c-${f.key}`}>{f.label}</label>
                <input id={`c-${f.key}`} className="field h-11 py-0 font-mono" type="number" min={0} max={60} value={cad[f.key]} onChange={(e) => setCad({ ...cad, [f.key]: Math.max(0, Number(e.target.value) || 0) })} />
                <p className="mt-1 text-xs text-jh-mute">{f.help}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-secondary">Save cadence</button>
            <button type="button" className="quiet" onClick={() => setCad(DEFAULT_CADENCE)}>Reset to defaults</button>
            {saved === "cadence" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Saved</p>}
          </div>
        </form>
      </section>

      {hasSample && (
        <section className="space-y-3" aria-labelledby="s-sample">
          <h2 id="s-sample" className="text-lg">Sample search</h2>
          <div className="card space-y-3 p-5">
            <p className="text-sm text-jh-body">{sample.applications.length} sample applications, {sample.contacts.length} contacts and their messages are in your account so the Pipeline had something to show. Remove them when your own search is under way.</p>
            {confirm ? <ConfirmBand text="Remove the sample search? Your own rows stay." confirmLabel="Remove" cancelLabel="Keep" onConfirm={removeSample} onCancel={() => setConfirm(false)} busy={busy} /> : <button type="button" onClick={() => setConfirm(true)} className="quiet hover:text-jh-red">Remove the sample search</button>}
          </div>
        </section>
      )}
    </div>
  );
}
