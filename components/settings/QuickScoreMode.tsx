"use client";

import { mergeDoc, paths } from "@/lib/firestore/db";
import type { Profile } from "@/lib/pipeline/types";
import { useText } from "@/components/text/TextProvider";
import { SETTINGS_TEXT } from "@/lib/text/settings";

// Quick score after a scan: automatic (every new role scored, the ones that pass land in the inbox) or manual (they
// wait in Find jobs until picked). Lives on Find jobs › Schedule, next to the scan it governs. Same field as before:
// profile.triageMode.
const MODES = [
  ["auto", "Quick-score automatically", "Every new role a scan finds is scored right away and the ones that pass land in your inbox. One small AI call per new role, up to 60 a scan."],
  ["manual", "I'll pick", "New roles wait in Find jobs, unscored. You choose which ones to quick-score, and only those spend."],
] as const;

export default function QuickScoreMode({ uid, profile }: { uid: string | undefined; profile: Profile | null | undefined }) {
  const tx = useText(SETTINGS_TEXT);
  return (
    <section className="space-y-3" aria-labelledby="s-scan">
      <h2 id="s-scan" className="text-lg">{tx("settings.score.after-a-scan")}</h2>
      <div className="card space-y-3 p-6">
        {MODES.map(([k, label, help]) => (
          <label key={k} className="flex items-start gap-3 text-sm">
            <input type="radio" name="triage-mode" className="mt-1" checked={(profile?.triageMode ?? "auto") === k} onChange={() => { if (uid) void mergeDoc(paths.profile(uid), { triageMode: k }); }} />
            <span><span className="font-semibold text-jh-ink">{label}</span><span className="block text-xs text-jh-mute">{help}</span></span>
          </label>
        ))}
        <p className="text-xs text-jh-mute">{tx("settings.score.applies-to-scans-you-run-and")}</p>
      </div>
    </section>
  );
}
