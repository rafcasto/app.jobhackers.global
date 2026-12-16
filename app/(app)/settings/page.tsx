"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { DEFAULT_CADENCE } from "@/lib/pipeline/cadence";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import type { CadenceSettings, Profile } from "@/lib/pipeline/types";
import Link from "next/link";
import { Shield } from "lucide-react";
import { ADMIN_HREF } from "@/lib/nav";
import ExtensionCard from "@/components/settings/ExtensionCard";
import MailboxCard from "@/components/settings/MailboxCard";
import { setLogosOn, useLogosOn } from "@/components/shell/CompanyLogo";
import { setBoardOn, useBoardOn } from "@/lib/pipeline/boardPref";

const CADENCE_FIELDS: { key: Exclude<keyof CadenceSettings, "interview_followups" | "enabled">; label: string; help: string }[] = [
  { key: "applied_first", label: "First follow-up", help: "Days after applying before the 1st nudge is due." },
  { key: "applied_subsequent", label: "Between follow-ups", help: "Days between nudges while Applied." },
  { key: "applied_max_followups", label: "Max follow-ups", help: "After this many with no reply the lead goes cold. Two is the default." },
  { key: "responded_initial", label: "Reply window", help: "Answer a company response within this many days." },
  { key: "responded_subsequent", label: "Responded / assessment cadence", help: "Days between touches while in Responded or Assessment." },
  { key: "interview_thankyou", label: "Thank-you note", help: "Due within this many days of reaching Interview." },
];

export default function SettingsPage() {
  const logosOn = useLogosOn();
  const boardOn = useBoardOn();
  const { user, isAdmin } = useAuth();
  const uid = user?.uid;
  const { data: profile } = useLiveDoc<Profile>(uid ? paths.profile(uid) : null);
  const p = usePipeline();
  const [name, setName] = useState({ firstName: "", lastName: "", country: "" });
  const [cad, setCad] = useState<CadenceSettings>(DEFAULT_CADENCE);
  const [saved, setSaved] = useState<"profile" | "cadence" | null>(null);
  // The forms follow what is saved until the member types: reset when the saved document changes.
  const [seenProfile, setSeenProfile] = useState(profile);
  if (seenProfile !== profile) { setSeenProfile(profile); setName({ firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "", country: profile?.country ?? "" }); }
  const [seenCadence, setSeenCadence] = useState(p.cadence);
  if (seenCadence !== p.cadence) { setSeenCadence(p.cadence); setCad(p.cadence); }

  async function saveProfile(e: React.FormEvent) { e.preventDefault(); if (!uid) return; await mergeDoc(paths.profile(uid), name); flash("profile"); }
  async function saveCadence(e: React.FormEvent) { e.preventDefault(); if (!uid) return; await mergeDoc(paths.cadence(uid), { ...cad }); flash("cadence"); }
  function flash(k: "profile" | "cadence") { setSaved(k); setTimeout(() => setSaved(null), 2500); }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="JobHacking" title="Settings" intro="Who you are, your follow-up cadence and the mailbox it sends from." />

      {isAdmin && (
        <Link href={ADMIN_HREF} className="card flex min-h-[44px] items-center gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist md:hidden">
          <Shield className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span className="font-display text-ui font-semibold text-jh-ink">Members</span>
          <span className="text-sm text-jh-mute">· admin</span>
        </Link>
      )}

      <section className="space-y-3" aria-labelledby="s-you">
        <h2 id="s-you" className="text-lg">You</h2>
        <form onSubmit={saveProfile} className="card space-y-4 p-6">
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
        <p className="max-w-prose text-sm text-jh-mute">Every date on Follow-ups and Today is derived from these. Change a number and every due date recomputes.</p>
        <form onSubmit={saveCadence} className="card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {CADENCE_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`c-${f.key}`}>{f.label}</label>
                <input id={`c-${f.key}`} className="field h-11 py-0 font-mono" type="number" min={0} max={60} value={cad[f.key]} onChange={(e) => setCad({ ...cad, [f.key]: Math.max(0, Number(e.target.value) || 0) })} />
                <p className="mt-1 text-xs text-jh-mute">{f.help}</p>
              </div>
            ))}
          </div>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={cad.enabled !== false} onChange={(e) => setCad({ ...cad, enabled: e.target.checked })} />
            <span><span className="font-semibold text-jh-ink">Follow-ups on</span><span className="block text-xs text-jh-mute">Off hides the follow-up lists and due dates on Follow-ups and Today. Contacts, drafts and replies keep working, and your logged follow-ups are kept. career-ops&rsquo; <code>follow_ups.enabled</code>.</span></span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={cad.interview_followups !== false} onChange={(e) => setCad({ ...cad, interview_followups: e.target.checked })} />
            <span><span className="font-semibold text-jh-ink">Interview follow-ups</span><span className="block text-xs text-jh-mute">Off leaves Interview rows out of the cadence — for when you manage interview scheduling yourself. career-ops&rsquo; <code>interview_followups</code>.</span></span>
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-secondary">Save cadence</button>
            <button type="button" className="quiet" onClick={() => setCad(DEFAULT_CADENCE)}>Reset to defaults</button>
            {saved === "cadence" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden /> Saved</p>}
          </div>
        </form>
      </section>

      <MailboxCard />

      <section className="space-y-3" aria-labelledby="s-scan">
        <h2 id="s-scan" className="text-lg">Triage after a scan</h2>
        <div className="card space-y-3 p-6">
          {([["auto", "Automatic", "Every new role a scan finds is scored right away and the ones that pass land in your inbox — career-ops' pipeline mode. One small AI call per new role, up to 60 a scan."], ["manual", "Manual", "New roles wait in Explore, unscored. You tick the ones worth a look and press Triage — only those spend. career-ops' web inbox works this way."]] as const).map(([k, label, help]) => (
            <label key={k} className="flex items-start gap-3 text-sm">
              <input type="radio" name="triage-mode" className="mt-1" checked={(profile?.triageMode ?? "auto") === k} onChange={() => { if (uid) void mergeDoc(paths.profile(uid), { triageMode: k }); }} />
              <span><span className="font-semibold text-jh-ink">{label}</span><span className="block text-xs text-jh-mute">{help}</span></span>
            </label>
          ))}
          <p className="text-xs text-jh-mute">Applies to scans you run and to <Link href="/scheduled-scans" className="link text-xs">scheduled scans</Link>.</p>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="s-display">
        <h2 id="s-display" className="text-lg">Display</h2>
        <div className="card p-6">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={logosOn} onChange={(e) => setLogosOn(e.target.checked)} />
            <span><span className="font-semibold text-jh-ink">Company logos</span><span className="block text-xs text-jh-mute">Shows each company&rsquo;s favicon beside its name, looked up by company name through this app (your browser never asks Google). Off shows a colored monogram. Saved in this browser. career-ops&rsquo; Config › logos.</span></span>
          </label>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={boardOn} onChange={(e) => setBoardOn(e.target.checked)} />
            <span><span className="font-semibold text-jh-ink">Board view in Pipeline</span><span className="block text-xs text-jh-mute">Adds a List · Board switch to the Pipeline: one column per stage, each card coloured by where the role came from — blue for the visible market (job boards, company portals, scans), amber for the hidden market (referrals, intros, contacts, your own pitches). Saved in this browser.</span></span>
          </label>
        </div>
      </section>

      <ExtensionCard />

      <p className="text-xs text-jh-mute"><Link href="/privacy" className="link text-xs">Privacy Policy</Link> · <Link href="/terms" className="link text-xs">Terms of Service</Link></p>
    </div>
  );
}
