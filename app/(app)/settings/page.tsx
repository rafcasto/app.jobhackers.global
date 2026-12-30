"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import PageHeader from "@/components/shell/PageHeader";
import { useAuth } from "@/components/AuthProvider";
import { mergeDoc, paths, useLiveDoc } from "@/lib/firestore/db";
import { DEFAULT_CADENCE } from "@/lib/pipeline/cadence";
import { usePipeline } from "@/lib/pipeline/usePipeline";
import { Mono } from "@/components/pipeline/shared";
import type { CadenceSettings, Profile } from "@/lib/pipeline/types";
import Link from "next/link";
import { PencilLine, Shield } from "lucide-react";
import { ADMIN_HREF, EDITOR_HREF } from "@/lib/nav";
import ExtensionCard from "@/components/settings/ExtensionCard";
import MailboxCard from "@/components/settings/MailboxCard";
import { setLogosOn, useLogosOn } from "@/components/shell/CompanyLogo";
import { setBoardOn, useBoardOn } from "@/lib/pipeline/boardPref";
import { useText } from "@/components/text/TextProvider";
import { SETTINGS_TEXT } from "@/lib/text/settings";

const CADENCE_FIELDS = ["applied_first", "applied_subsequent", "applied_max_followups", "responded_initial", "responded_subsequent", "interview_thankyou"] as const satisfies readonly (keyof CadenceSettings)[];

export default function SettingsPage() {
  const tx = useText(SETTINGS_TEXT);
  const logosOn = useLogosOn();
  const boardOn = useBoardOn();
  const { user, isAdmin, isEditor } = useAuth();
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
    <div className="max-w-2xl space-y-8">
      <PageHeader eyebrow="JobHacking" title={tx("settings.settings")} intro={tx("settings.your-details-email-and-follow-up")} />

      {isAdmin && (
        <Link href={ADMIN_HREF} className="card flex min-h-[44px] items-center gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist md:hidden">
          <Shield className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span className="font-display text-ui font-semibold text-jh-ink">Members</span>
          <span className="text-sm text-jh-mute">· admin</span>
        </Link>
      )}
      {isEditor && (
        <Link href={EDITOR_HREF} className="card flex min-h-[44px] items-center gap-3 px-4 py-3 transition-colors duration-200 ease-out hover:bg-jh-mist md:hidden">
          <PencilLine className="h-4 w-4 text-jh-mute" strokeWidth={1.5} aria-hidden />
          <span className="font-display text-ui font-semibold text-jh-ink">Editor</span>
          <span className="text-sm text-jh-mute">· the app&rsquo;s wording</span>
        </Link>
      )}

      <MailboxCard />

      <section className="space-y-3" aria-labelledby="s-you">
        <h2 id="s-you" className="text-lg">{tx("settings.you")}</h2>
        <form onSubmit={saveProfile} className="card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="fn">{tx("settings.first-name")}</label><input id="fn" className="field h-11 py-0" value={name.firstName} onChange={(e) => setName({ ...name, firstName: e.target.value })} /></div>
            <div><label className="label" htmlFor="ln">{tx("settings.last-name")}</label><input id="ln" className="field h-11 py-0" value={name.lastName} onChange={(e) => setName({ ...name, lastName: e.target.value })} /></div>
            <div><label className="label" htmlFor="co">{tx("settings.country")}</label><input id="co" className="field h-11 py-0" value={name.country} onChange={(e) => setName({ ...name, country: e.target.value })} /></div>
            <div><span className="label">{tx("settings.sign-in-email")}</span><p className="fact truncate">{user?.email}</p></div>
          </div>
          <div className="flex items-center gap-3"><button type="submit" className="btn-primary">{tx("settings.save")}</button>{saved === "profile" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}{tx("settings.saved")}</p>}</div>
        </form>
      </section>

      <section className="space-y-3" aria-labelledby="s-cad">
        <h2 id="s-cad" className="text-lg">{tx("settings.follow-up-timing")}</h2>
        <p className="max-w-prose text-sm text-jh-mute">{tx("settings.first-nudge")}{" "}<Mono>{p.cadence.applied_first}</Mono>{" "}{tx("settings.days-after-applying-then-every")}{" "}<Mono>{p.cadence.applied_subsequent}</Mono>{" "}{tx("settings.days-up-to")}{" "}<Mono>{p.cadence.applied_max_followups}</Mono>{tx("settings.every-date-on-follow-ups-and")}</p>
        <form onSubmit={saveCadence} className="card space-y-4 p-6">
          <details className="text-sm">
            <summary className="cursor-pointer list-none text-jh-ink underline-offset-2 hover:underline">{tx("settings.change-the-days")}</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {CADENCE_FIELDS.map((f) => (
              <div key={f}>
                <label className="label" htmlFor={`c-${f}`}>{tx(`settings.cadence.${f}.label`)}</label>
                <input id={`c-${f}`} className="field h-11 py-0 font-mono" type="number" min={0} max={60} value={cad[f]} onChange={(e) => setCad({ ...cad, [f]: Math.max(0, Number(e.target.value) || 0) })} />
                <p className="mt-1 text-xs text-jh-mute">{tx(`settings.cadence.${f}.help`)}</p>
              </div>
            ))}
          </div>
          </details>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={cad.enabled !== false} onChange={(e) => setCad({ ...cad, enabled: e.target.checked })} />
            <span><span className="font-semibold text-jh-ink">{tx("settings.remind-me-to-follow-up")}</span><span className="block text-xs text-jh-mute">{tx("settings.off-hides-the-follow-up-lists")}</span></span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={cad.interview_followups !== false} onChange={(e) => setCad({ ...cad, interview_followups: e.target.checked })} />
            <span><span className="font-semibold text-jh-ink">{tx("settings.include-interviews-in-follow-up-reminders")}</span><span className="block text-xs text-jh-mute">{tx("settings.off-leaves-interview-rows-out-of")}</span></span>
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" className="btn-secondary">{tx("settings.save-timing")}</button>
            <button type="button" className="quiet" onClick={() => setCad(DEFAULT_CADENCE)}>{tx("settings.reset-to-defaults")}</button>
            {saved === "cadence" && <p role="status" className="flex items-center gap-2 text-sm text-rb-green-dark"><Check className="h-4 w-4" strokeWidth={2} aria-hidden />{" "}{tx("settings.saved")}</p>}
          </div>
        </form>
      </section>


      <section className="space-y-3" aria-labelledby="s-display">
        <h2 id="s-display" className="text-lg">{tx("settings.display")}</h2>
        <div className="card p-6">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={logosOn} onChange={(e) => setLogosOn(e.target.checked)} />
            <span><span className="font-semibold text-jh-ink">{tx("settings.show-company-logos")}</span><span className="block text-xs text-jh-mute">Shows each company&rsquo;s favicon beside its name, looked up by company name through this app (your browser never asks Google). Off shows a colored monogram. Saved in this browser.</span></span>
          </label>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={boardOn} onChange={(e) => setBoardOn(e.target.checked)} />
            <span><span className="font-semibold text-jh-ink">{tx("settings.board-view-in-pipeline")}</span><span className="block text-xs text-jh-mute">{tx("settings.adds-a-list-board-switch-to")}</span></span>
          </label>
        </div>
      </section>

      <ExtensionCard />

      <p className="text-xs text-jh-mute"><Link href="/privacy" className="link text-xs">Privacy Policy</Link> · <Link href="/terms" className="link text-xs">Terms of Service</Link></p>
    </div>
  );
}
